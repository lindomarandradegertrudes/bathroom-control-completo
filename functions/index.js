const { onSchedule } = require("firebase-functions/v2/scheduler");
const { onCall, HttpsError } = require("firebase-functions/v2/https");
const { defineSecret } = require("firebase-functions/params");
const { initializeApp } = require("firebase-admin/app");
const { getAuth } = require("firebase-admin/auth");
const { getFirestore, Timestamp, FieldValue } = require("firebase-admin/firestore");
const nodemailer = require("nodemailer");
const PDFDocument = require("pdfkit");

initializeApp();

const EMAIL_REMETENTE = "lgertrudes01@gmail.com";
const EMAIL_SENHA_APP = defineSecret("EMAIL_SENHA_APP");
const NOME_ESCOLA = "Escola Municipal Carlos Heins Funke";

async function exigirPapel(request, papeis) {
  if (!request.auth) throw new HttpsError("unauthenticated", "Login necessario.");
  const perfil = await getFirestore().collection("usuarios").doc(request.auth.uid).get();
  if (!perfil.exists || !papeis.includes(perfil.data().papel)) {
    throw new HttpsError("permission-denied", "Usuario sem permissao para esta operacao.");
  }
  return perfil.data();
}

exports.cadastrarProfessor = onCall({ region: "southamerica-east1" }, async (request) => {
  await exigirPapel(request, ["admin"]);
  const { nome, email, senha, turmaPadrao } = request.data || {};
  if (typeof nome !== "string" || !nome.trim() ||
      typeof email !== "string" || !email.trim() ||
      typeof senha !== "string" || senha.length < 6 ||
      typeof turmaPadrao !== "string") {
    throw new HttpsError("invalid-argument", "Informe nome, e-mail e senha com pelo menos seis caracteres.");
  }

  let usuario;
  try {
    usuario = await getAuth().createUser({ email: email.trim(), password: senha });
  } catch (erro) {
    if (erro.code === "auth/email-already-exists") {
      throw new HttpsError("already-exists", "Este e-mail ja esta cadastrado.");
    }
    if (erro.code === "auth/invalid-email" || erro.code === "auth/invalid-password") {
      throw new HttpsError("invalid-argument", "E-mail ou senha invalidos.");
    }
    throw erro;
  }
  try {
    await getFirestore().collection("usuarios").doc(usuario.uid).set({
      nome: nome.trim(), email: email.trim(), turmaPadrao: turmaPadrao.trim(), papel: "professor",
    });
  } catch (erro) {
    try {
      await getAuth().deleteUser(usuario.uid);
    } catch (erroExclusao) {
      console.error("Falha ao remover conta sem perfil apos erro de cadastro.", erroExclusao);
    }
    console.error("Falha ao gravar perfil do professor.", erro);
    throw new HttpsError("internal", "Nao foi possivel concluir o cadastro. Verifique as contas antes de tentar novamente.");
  }
  return { sucesso: true };
});

exports.registrarSaida = onCall({ region: "southamerica-east1" }, async (request) => {
  const perfil = await exigirPapel(request, ["admin", "professor"]);
  const { alunoId } = request.data || {};
  if (typeof alunoId !== "string" || !alunoId || alunoId.includes("/") || alunoId.length > 1500) {
    throw new HttpsError("invalid-argument", "Aluno invalido.");
  }
  if (typeof perfil.nome !== "string" || !perfil.nome.trim()) {
    throw new HttpsError("failed-precondition", "O perfil precisa ter um nome para registrar saidas.");
  }

  const db = getFirestore();
  const agora = new Date();
  const diaKey = agora.toISOString().slice(0, 10);
  const hora = new Intl.DateTimeFormat("pt-BR", {
    timeZone: "America/Sao_Paulo", hour: "2-digit", minute: "2-digit", hour12: false,
  }).format(agora);
  const alunoRef = db.collection("alunos").doc(alunoId);
  const contadorRef = db.collection("contadores").doc(`${alunoId}_${diaKey}`);
  const saidaRef = db.collection("saidas").doc();

  await db.runTransaction(async (transacao) => {
    const alunoSnap = await transacao.get(alunoRef);
    const contadorSnap = await transacao.get(contadorRef);
    if (!alunoSnap.exists) throw new HttpsError("not-found", "Aluno nao encontrado.");
    const aluno = alunoSnap.data();
    const total = contadorSnap.exists ? contadorSnap.data().total : 0;
    if (!Number.isInteger(total) || total < 0) {
      throw new HttpsError("failed-precondition", "Contador do aluno invalido.");
    }
    const dados = {
      alunoId, nomeAluno: aluno.nome, turma: aluno.turma,
      isencaoMedica: aluno.isencaoMedica || false,
    };
    transacao.set(contadorRef, { ...dados, diaKey, total: total + 1, ultimaHora: hora }, { merge: true });
    transacao.create(saidaRef, {
      ...dados, numero: aluno.numero, professor: perfil.nome, diaKey, hora,
      criadoEm: FieldValue.serverTimestamp(),
    });
  });
  return { sucesso: true };
});

function formatarData(date) {
  return date.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric" });
}
function inicioDia(d) { const x = new Date(d); x.setHours(0,0,0,0); return x; }
function fimDia(d) { const x = new Date(d); x.setHours(23,59,59,999); return x; }

async function buscarDados(dataInicio, dataFim) {
  const db = getFirestore();
  const snap = await db.collection("saidas")
    .where("criadoEm", ">=", Timestamp.fromDate(dataInicio))
    .where("criadoEm", "<=", Timestamp.fromDate(dataFim))
    .get();

  const saidas = snap.docs.map(d => d.data());
  const porTurma = {};
  saidas.forEach(s => {
    if (!porTurma[s.turma]) porTurma[s.turma] = { total: 0, alunos: {} };
    porTurma[s.turma].total++;
    if (!porTurma[s.turma].alunos[s.nomeAluno]) {
      porTurma[s.turma].alunos[s.nomeAluno] = { nome: s.nomeAluno, total: 0, isencaoMedica: s.isencaoMedica || false };
    }
    porTurma[s.turma].alunos[s.nomeAluno].total++;
  });

  const usuariosSnap = await db.collection("usuarios").get();
  const destinatarios = usuariosSnap.docs.map(d => d.data()).filter(u => u.email).map(u => u.email);

  return { saidas, porTurma, totalGeral: saidas.length, destinatarios };
}

async function gerarPDF(dados, tipo, dataInicio, dataFim) {
  const { porTurma, totalGeral } = dados;
  const turmas = Object.keys(porTurma).sort();
  const periodoStr = formatarData(dataInicio) + " a " + formatarData(dataFim);
  const AZUL = "#185FA5";
  const CINZA = "#6b6b6b";
  const PRETO = "#1a1a1a";
  const CORES = ["#185FA5","#0F6E56","#854F0B","#993556","#A32D2D","#3B6D11"];

  return new Promise((resolve, reject) => {
    try {
      const doc = new PDFDocument({ margin: 50, size: "A4", bufferPages: true });
      const buffers = [];
      doc.on("data", chunk => buffers.push(chunk));
      doc.on("end", () => resolve(Buffer.concat(buffers)));
      doc.on("error", reject);

      // Cabeçalho
      doc.rect(0, 0, doc.page.width, 80).fill(AZUL);
      doc.fillColor("#ffffff").fontSize(20).font("Helvetica-Bold").text(NOME_ESCOLA, 50, 20);
      doc.fontSize(12).font("Helvetica").text("Relatorio " + tipo + " - Controle de Banheiro", 50, 46);
      doc.fontSize(10).text("Periodo: " + periodoStr, 50, 62);

      // Resumo
      doc.fillColor(PRETO).fontSize(14).font("Helvetica-Bold").text("Resumo geral", 50, 100);
      doc.moveTo(50, 118).lineTo(545, 118).stroke(AZUL);
      const boxes = [
        { label: "Total de saidas", valor: totalGeral },
        { label: "Turmas monitoradas", valor: turmas.length },
        { label: "Media por turma", valor: turmas.length ? (totalGeral / turmas.length).toFixed(1) : 0 },
      ];
      boxes.forEach((b, i) => {
        const x = 50 + i * 168;
        doc.rect(x, 125, 150, 60).fill("#f0f4f8").stroke("#d0d8e0");
        doc.fillColor(AZUL).fontSize(22).font("Helvetica-Bold").text(String(b.valor), x, 135, { width: 150, align: "center" });
        doc.fillColor(CINZA).fontSize(10).font("Helvetica").text(b.label, x, 158, { width: 150, align: "center" });
      });

      // Gráfico
      doc.fillColor(PRETO).fontSize(13).font("Helvetica-Bold").text("Saidas por turma", 50, 210);
      doc.moveTo(50, 226).lineTo(545, 226).stroke(AZUL);
      const maxVal = Math.max(...turmas.map(t => porTurma[t].total), 1);
      let yGraf = 240;
      turmas.forEach((turma, i) => {
        const val = porTurma[turma].total;
        const barW = Math.max((val / maxVal) * 350, 4);
        doc.fillColor(CORES[i % CORES.length]).rect(130, yGraf, barW, 16).fill();
        doc.fillColor(PRETO).fontSize(10).font("Helvetica").text("Turma " + turma, 50, yGraf + 2, { width: 75 });
        doc.fillColor(CINZA).fontSize(9).text(String(val), 135 + barW + 4, yGraf + 3);
        yGraf += 26;
      });

      // Tabela
      doc.addPage();
      doc.fillColor(PRETO).fontSize(14).font("Helvetica-Bold").text("Detalhamento por turma", 50, 50);
      doc.moveTo(50, 68).lineTo(545, 68).stroke(AZUL);
      let y = 80;
      for (const turma of turmas) {
        if (y > 700) { doc.addPage(); y = 50; }
        doc.rect(50, y, 495, 24).fill(AZUL);
        doc.fillColor("#ffffff").fontSize(11).font("Helvetica-Bold")
          .text("Turma " + turma + "  -  " + porTurma[turma].total + " saidas", 56, y + 6);
        y += 28;
        doc.rect(50, y, 495, 20).fill("#e8f0f8");
        doc.fillColor(CINZA).fontSize(9).font("Helvetica-Bold");
        doc.text("N", 56, y+5, { width: 25 });
        doc.text("Aluno", 82, y+5, { width: 300 });
        doc.text("Saidas", 390, y+5, { width: 60, align: "center" });
        doc.text("Isencao", 455, y+5, { width: 85, align: "center" });
        y += 22;
        Object.values(porTurma[turma].alunos).sort((a,b) => b.total - a.total).forEach((aluno, idx) => {
          if (y > 720) { doc.addPage(); y = 50; }
          if (idx % 2 === 0) doc.rect(50, y, 495, 18).fill("#f8f9fa");
          doc.fillColor(PRETO).fontSize(9).font("Helvetica");
          doc.text(String(idx+1), 56, y+4, { width: 25 });
          doc.text(aluno.nome, 82, y+4, { width: 300 });
          const cor = aluno.total >= 5 ? "#A32D2D" : aluno.total >= 3 ? "#854F0B" : "#0F6E56";
          doc.fillColor(cor).font("Helvetica-Bold").text(String(aluno.total), 390, y+4, { width: 60, align: "center" });
          doc.fillColor(aluno.isencaoMedica ? "#993556" : CINZA).font("Helvetica")
            .text(aluno.isencaoMedica ? "Sim" : "Nao", 455, y+4, { width: 85, align: "center" });
          y += 18;
        });
        y += 14;
      }

      // Rodapé
      const range = doc.bufferedPageRange();
      for (let i = 0; i < range.count; i++) {
        doc.switchToPage(range.start + i);
        doc.fillColor(CINZA).fontSize(8).font("Helvetica")
          .text("Gerado em " + formatarData(new Date()) + " - " + NOME_ESCOLA + " - Pagina " + (i+1) + " de " + range.count,
            50, doc.page.height - 30, { align: "center", width: 495 });
      }

      doc.end();
    } catch(err) { reject(err); }
  });
}

async function enviarEmail(destinatarios, assunto, corpo, pdfBuffer, nomeArquivo) {
  const transporter = nodemailer.createTransport({ service: "gmail", auth: { user: EMAIL_REMETENTE, pass: EMAIL_SENHA_APP.value() } });
  await transporter.sendMail({
    from: '"' + NOME_ESCOLA + '" <' + EMAIL_REMETENTE + '>',
    to: destinatarios.join(", "), subject: assunto, html: corpo,
    attachments: [{ filename: nomeArquivo, content: pdfBuffer, contentType: "application/pdf" }]
  });
}

function corpoEmail(tipo, periodoStr, totalGeral, qtdTurmas) {
  return '<div style="font-family:Arial,sans-serif;max-width:600px">'
    + '<div style="background:#185FA5;padding:24px;border-radius:8px 8px 0 0">'
    + '<h2 style="color:#fff;margin:0">' + NOME_ESCOLA + '</h2>'
    + '<p style="color:#cce0f5;margin:4px 0 0">Relatorio ' + tipo + '</p></div>'
    + '<div style="background:#f8f9fa;padding:24px;border-radius:0 0 8px 8px">'
    + '<p>Relatorio <strong>' + tipo.toLowerCase() + '</strong> do periodo <strong>' + periodoStr + '</strong>.</p>'
    + '<div style="background:#fff;border:1px solid #e0e0e0;border-radius:8px;padding:16px;margin:16px 0">'
    + '<p style="margin:0;color:#6b6b6b;font-size:13px">Total de saidas</p>'
    + '<p style="margin:4px 0 0;font-size:28px;font-weight:bold;color:#185FA5">' + totalGeral + '</p>'
    + '<p style="margin:8px 0 0;color:#6b6b6b;font-size:13px">' + qtdTurmas + ' turmas</p></div>'
    + '<p style="color:#999;font-size:11px">Gerado automaticamente.</p></div></div>';
}

async function processarRelatorio(tipo, dataInicio, dataFim) {
  const dados = await buscarDados(inicioDia(dataInicio), fimDia(dataFim));
  if (!dados.saidas.length) return null;
  const pdfBuffer = await gerarPDF(dados, tipo, dataInicio, dataFim);
  return { dados, pdfBuffer };
}

// ── Envio manual por e-mail ──────────────────────────────────────
exports.enviarRelatorioManual = onCall({ region: "southamerica-east1", secrets: [EMAIL_SENHA_APP] }, async (request) => {
  await exigirPapel(request, ["admin", "professor"]);
  const { tipo, dataInicio, dataFim } = request.data;
  if (!["Semanal", "Mensal"].includes(tipo)) throw new HttpsError("invalid-argument", "Tipo invalido.");

  const resultado = await processarRelatorio(tipo, new Date(dataInicio), new Date(dataFim));
  if (!resultado) return { sucesso: false, mensagem: "Nenhuma saida no periodo." };

  const { dados, pdfBuffer } = resultado;
  const periodoStr = formatarData(new Date(dataInicio)) + " a " + formatarData(new Date(dataFim));
  const nomeArquivo = "relatorio_" + tipo.toLowerCase() + "_" + dataInicio.slice(0,10) + ".pdf";

  await enviarEmail(dados.destinatarios,
    "Relatorio " + tipo + " - " + periodoStr + " - " + NOME_ESCOLA,
    corpoEmail(tipo, periodoStr, dados.totalGeral, Object.keys(dados.porTurma).length),
    pdfBuffer, nomeArquivo);

  return { sucesso: true, mensagem: "Relatorio enviado com sucesso!" };
});

// ── Download direto do PDF (retorna base64) ──────────────────────
exports.gerarPDFManual = onCall({ region: "southamerica-east1" }, async (request) => {
  await exigirPapel(request, ["admin", "professor"]);
  const { tipo, dataInicio, dataFim } = request.data;
  if (!["Semanal", "Mensal"].includes(tipo)) throw new HttpsError("invalid-argument", "Tipo invalido.");

  const resultado = await processarRelatorio(tipo, new Date(dataInicio), new Date(dataFim));
  if (!resultado) throw new HttpsError("not-found", "Nenhuma saida encontrada no periodo selecionado.");

  return { sucesso: true, pdf: resultado.pdfBuffer.toString("base64") };
});

// ── Reset automático à meia-noite (horário de Brasília) ──────────
exports.resetDiario = onSchedule(
  { schedule: "0 3 * * *", timeZone: "America/Sao_Paulo", region: "southamerica-east1" },
  async () => {
    const db = getFirestore();
    const ontem = new Date();
    ontem.setDate(ontem.getDate() - 1);
    const ontemKey = ontem.toISOString().slice(0, 10);

    const snap = await db.collection("contadores")
      .where("diaKey", "==", ontemKey)
      .get();

    const batch = db.batch();
    snap.docs.forEach((d) => batch.delete(d.ref));
    await batch.commit();

    console.log("Reset concluido: " + snap.size + " contadores de " + ontemKey + " removidos.");
  }
);
