const { before, after, test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { initializeTestEnvironment, assertFails, assertSucceeds } = require("@firebase/rules-unit-testing");
const { initializeApp, deleteApp } = require("firebase/app");
const { getAuth, connectAuthEmulator, createUserWithEmailAndPassword, signInWithEmailAndPassword } = require("firebase/auth");
const { getFunctions, connectFunctionsEmulator, httpsCallable } = require("firebase/functions");
const { collection, doc, getDoc, getDocs, setDoc, updateDoc, deleteDoc } = require("firebase/firestore");

const projectId = "demo-bathroom-control";
const apps = [];
let env;
let admin;
let professor;
let semPerfil;
let anonimo;

async function criarSessao(nome) {
  const app = initializeApp({ projectId, apiKey: "fake-api-key" }, nome);
  apps.push(app);
  const auth = getAuth(app);
  connectAuthEmulator(auth, "http://127.0.0.1:9099", { disableWarnings: true });
  const cred = await createUserWithEmailAndPassword(auth, `${nome}@example.test`, "senha123");
  const functions = getFunctions(app, "southamerica-east1");
  connectFunctionsEmulator(functions, "127.0.0.1", 5001);
  return { app, auth, functions, uid: cred.user.uid };
}

function chamar(sessao, nome, dados) {
  return httpsCallable(sessao.functions, nome)(dados);
}

before(async () => {
  env = await initializeTestEnvironment({
    projectId,
    firestore: { rules: fs.readFileSync(path.join(__dirname, "..", "firestore.rules"), "utf8") },
  });
  await env.clearFirestore();
  admin = await criarSessao("admin");
  professor = await criarSessao("professor");
  semPerfil = await criarSessao("sem-perfil");
  const appAnonimo = initializeApp({ projectId, apiKey: "fake-api-key" }, "anonimo");
  apps.push(appAnonimo);
  const funcoesAnonimas = getFunctions(appAnonimo, "southamerica-east1");
  connectFunctionsEmulator(funcoesAnonimas, "127.0.0.1", 5001);
  anonimo = { functions: funcoesAnonimas };
  await env.withSecurityRulesDisabled(async context => {
    const db = context.firestore();
    await setDoc(doc(db, "usuarios", admin.uid), { nome: "Admin", papel: "admin", email: "admin@example.test" });
    await setDoc(doc(db, "usuarios", professor.uid), { nome: "Professora", papel: "professor", email: "professor@example.test" });
    await setDoc(doc(db, "alunos", "turma_001"), {
      nome: "Aluno", turma: "Turma", numero: 1, ativo: true,
      isencaoMedica: true, motivoMedico: "Informacao de teste",
    });
  });
});

after(async () => {
  if (env) await env.cleanup();
  await Promise.all(apps.map(app => deleteApp(app)));
});

test("regras permitem leitura aos papeis autorizados e reservam perfis e alunos ao admin", async () => {
  const dbProfessor = env.authenticatedContext(professor.uid).firestore();
  const dbAdmin = env.authenticatedContext(admin.uid).firestore();
  const dbSemPerfil = env.authenticatedContext(semPerfil.uid).firestore();
  const dbAnonimo = env.unauthenticatedContext().firestore();

  const aluno = await assertSucceeds(getDoc(doc(dbProfessor, "alunos", "turma_001")));
  assert.equal(aluno.data().motivoMedico, "Informacao de teste");
  await assertSucceeds(getDocs(collection(dbProfessor, "alunos")));
  await assertSucceeds(getDoc(doc(dbProfessor, "usuarios", professor.uid)));
  await assertFails(getDocs(collection(dbProfessor, "usuarios")));
  await assertFails(updateDoc(doc(dbProfessor, "usuarios", professor.uid), { papel: "admin" }));
  await assertFails(updateDoc(doc(dbProfessor, "alunos", "turma_001"), { motivoMedico: "alterado" }));
  await assertFails(getDoc(doc(dbSemPerfil, "alunos", "turma_001")));
  await assertFails(setDoc(doc(dbSemPerfil, "usuarios", semPerfil.uid), { papel: "admin" }));
  await assertFails(getDoc(doc(dbAnonimo, "alunos", "turma_001")));
  await assertSucceeds(getDocs(collection(dbAdmin, "usuarios")));
  await assertSucceeds(updateDoc(doc(dbAdmin, "alunos", "turma_001"), { motivoMedico: "Informacao de teste" }));
});

test("relatorios exigem admin ou professor mesmo quando a chamada esta autenticada", async () => {
  const dados = { tipo: "Semanal", dataInicio: "2000-01-01", dataFim: "2000-01-02" };
  await assert.rejects(chamar(anonimo, "gerarPDFManual", dados), { code: "functions/unauthenticated" });
  await assert.rejects(chamar(semPerfil, "gerarPDFManual", dados), { code: "functions/permission-denied" });
  await assert.rejects(chamar(professor, "gerarPDFManual", dados), { code: "functions/not-found" });
  await assert.rejects(chamar(admin, "gerarPDFManual", dados), { code: "functions/not-found" });
  await assert.rejects(chamar(semPerfil, "enviarRelatorioManual", dados), { code: "functions/permission-denied" });
  const resposta = await chamar(professor, "enviarRelatorioManual", dados);
  assert.equal(resposta.data.sucesso, false);
});

test("somente admin cadastra professor sem alterar sua propria sessao", async () => {
  const dados = { nome: "Novo Professor", email: "novo@example.test", senha: "senha123", turmaPadrao: "Turma" };
  await assert.rejects(chamar(anonimo, "cadastrarProfessor", dados), { code: "functions/unauthenticated" });
  await assert.rejects(chamar(professor, "cadastrarProfessor", dados), { code: "functions/permission-denied" });
  await chamar(admin, "cadastrarProfessor", dados);
  await assert.rejects(chamar(admin, "cadastrarProfessor", dados), { code: "functions/already-exists" });
  assert.equal(admin.auth.currentUser.uid, admin.uid);

  const app = initializeApp({ projectId, apiKey: "fake-api-key" }, "novo");
  apps.push(app);
  const auth = getAuth(app);
  connectAuthEmulator(auth, "http://127.0.0.1:9099", { disableWarnings: true });
  const cred = await signInWithEmailAndPassword(auth, dados.email, dados.senha);
  const dbNovo = env.authenticatedContext(cred.user.uid).firestore();
  const perfil = await assertSucceeds(getDoc(doc(dbNovo, "usuarios", cred.user.uid)));
  assert.equal(perfil.data().papel, "professor");
});

test("registro atomico usa dados confiaveis e proibe escrita direta nos registros", async () => {
  const dbProfessor = env.authenticatedContext(professor.uid).firestore();
  const dbAdmin = env.authenticatedContext(admin.uid).firestore();
  await assert.rejects(chamar(anonimo, "registrarSaida", { alunoId: "turma_001" }), { code: "functions/unauthenticated" });
  await assert.rejects(chamar(semPerfil, "registrarSaida", { alunoId: "turma_001" }), { code: "functions/permission-denied" });
  await assert.rejects(chamar(professor, "registrarSaida", { alunoId: "inexistente" }), { code: "functions/not-found" });
  await Promise.all([
    chamar(professor, "registrarSaida", { alunoId: "turma_001", professor: "Falso" }),
    chamar(professor, "registrarSaida", { alunoId: "turma_001" }),
  ]);
  const saidas = await assertSucceeds(getDocs(collection(dbProfessor, "saidas")));
  assert.equal(saidas.size, 2);
  assert.ok(saidas.docs.every(d => d.data().professor === "Professora" && d.data().nomeAluno === "Aluno"));
  const contadores = await assertSucceeds(getDocs(collection(dbProfessor, "contadores")));
  assert.equal(contadores.size, 1);
  assert.equal(contadores.docs[0].data().total, 2);
  await assertFails(updateDoc(doc(dbProfessor, "saidas", saidas.docs[0].id), { professor: "Falso" }));
  await assertFails(deleteDoc(doc(dbProfessor, "saidas", saidas.docs[0].id)));
  await assertFails(updateDoc(doc(dbProfessor, "contadores", contadores.docs[0].id), { total: 0 }));
  await assertFails(setDoc(doc(dbProfessor, "saidas", "falsa"), { alunoId: "turma_001" }));
  await assertFails(deleteDoc(doc(dbAdmin, "saidas", saidas.docs[0].id)));
});
