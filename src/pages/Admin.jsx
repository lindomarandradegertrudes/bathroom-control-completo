import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { collection, onSnapshot, doc, setDoc, query, where } from "firebase/firestore";
import { getFunctions, httpsCallable } from "firebase/functions";
import { db } from "../firebase";
import { useAuth } from "../hooks/useAuth";
import { importarDoSheets } from "../utils/importarSheets";
import BarraSuperior from "../components/BarraSuperior";

const ABAS = ["Planilha", "Professores", "Isenções médicas", "Relatório"];

export default function Admin() {
  const { logout } = useAuth();
  const [aba, setAba] = useState(0);
  const [sheetsUrl, setSheetsUrl] = useState("");
  const [importStatus, setImportStatus] = useState(null);
  const [importando, setImportando] = useState(false);
  const [isencoes, setIsencoes] = useState([]);
  const [alunos, setAlunos] = useState([]);
  const [professores, setProfessores] = useState([]);
  const [novoProf, setNovoProf] = useState({ nome:"", email:"", senha:"", turmaPadrao:"" });
  const [turmas, setTurmas] = useState([]);
  const [relatorio, setRelatorio] = useState([]);

  useEffect(() => {
    const unsub = onSnapshot(collection(db,"alunos"), snap => {
      const lista = snap.docs.map(d => ({ id: d.id, ...d.data() }));
      setAlunos(lista);
      setTurmas([...new Set(lista.map(a => a.turma))].sort());
      setIsencoes(lista.filter(a => a.isencaoMedica));
    });
    return unsub;
  }, []);

  useEffect(() => {
    const q = query(collection(db,"usuarios"), where("papel","==","professor"));
    const unsub = onSnapshot(q, snap => setProfessores(snap.docs.map(d => ({ id: d.id, ...d.data() }))));
    return unsub;
  }, []);

  useEffect(() => {
    if (aba !== 3) return;
    const diaKey = new Date().toISOString().slice(0,10);
    const unsub = onSnapshot(query(collection(db,"contadores"), where("diaKey","==",diaKey)), snap => {
      setRelatorio(snap.docs.map(d => ({ id: d.id, ...d.data() })));
    });
    return unsub;
  }, [aba]);

  async function handleImportar() {
    setImportando(true); setImportStatus(null);
    try {
      const resultado = await importarDoSheets(sheetsUrl);
      setImportStatus({ ok: true, msg: `${resultado.total} alunos importados · turmas: ${resultado.turmas.join(", ")}` });
    } catch (e) { setImportStatus({ ok: false, msg: e.message }); }
    finally { setImportando(false); }
  }

  async function handleCadastrarProfessor() {
    const { nome, email, senha, turmaPadrao } = novoProf;
    if (!nome || !email || !senha) return alert("Preencha nome, e-mail e senha.");
    try {
      const cadastrar = httpsCallable(getFunctions(undefined, "southamerica-east1"), "cadastrarProfessor");
      await cadastrar({ nome, email, senha, turmaPadrao });
      setNovoProf({ nome:"", email:"", senha:"", turmaPadrao:"" });
      alert("Professor cadastrado com sucesso!");
    } catch (e) { alert("Erro: " + e.message); }
  }

  async function toggleIsencao(alunoId, valor, motivo="") {
    await setDoc(doc(db,"alunos",alunoId), { isencaoMedica: valor, motivoMedico: motivo }, { merge: true });
  }

  function exportarCSV() {
    const linhas = [
      ["Turma","Aluno","Saídas hoje","Isenção médica"].join(","),
      ...relatorio.map(r => [r.turma, r.nomeAluno, r.total, r.isencaoMedica ? "sim" : "não"].join(","))
    ];
    const blob = new Blob([linhas.join("\n")], { type:"text/csv" });
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob);
    a.download = `relatorio_${new Date().toISOString().slice(0,10)}.csv`; a.click();
  }

  return (
    <div className="app-container">
      <BarraSuperior titulo="Administração" subtitulo="Configurações do sistema">
        <Link to="/professor" className="btn-nav">Minha turma</Link>
        <button className="btn-nav" onClick={logout}>Sair</button>
      </BarraSuperior>

      <div className="abas">
        {ABAS.map((a, i) => (
          <button key={a} className={`aba ${aba === i ? "aba-ativa" : ""}`} onClick={() => setAba(i)}>{a}</button>
        ))}
      </div>

      {aba === 0 && (
        <div className="card">
          <div className="card-titulo">Importar do Google Sheets</div>
          <div className="info-box" style={{ marginTop:8 }}>
            <strong>Formato esperado:</strong> colunas <code>turma</code>, <code>nome_aluno</code>, <code>numero</code>, <code>isencao_medica</code>, <code>motivo_medico</code>.<br />
            No Sheets: <em>Arquivo → Compartilhar → Publicar na web → CSV</em>
          </div>
          <label className="field-label">URL da planilha (CSV público)</label>
          <input className="field-input" value={sheetsUrl} onChange={e => setSheetsUrl(e.target.value)}
            placeholder="https://docs.google.com/spreadsheets/d/.../pub?output=csv" />
          <button className="btn-primario" onClick={handleImportar} disabled={importando || !sheetsUrl}>
            {importando ? "Importando…" : "Importar turmas"}
          </button>
          {importStatus && <p className={importStatus.ok ? "msg-ok" : "msg-erro"} style={{ marginTop:8 }}>{importStatus.msg}</p>}
          <div style={{ marginTop:24 }}>
            <div className="card-titulo">Reset automático</div>
            <p className="texto-secundario" style={{ marginTop:4 }}>Os contadores são zerados automaticamente à meia-noite via Firebase Cloud Function.</p>
          </div>
        </div>
      )}

      {aba === 1 && (
        <div className="card">
          <div className="card-titulo">Cadastrar professor</div>
          <input className="field-input" placeholder="Nome completo" value={novoProf.nome} onChange={e => setNovoProf({...novoProf, nome:e.target.value})} />
          <input className="field-input" type="email" placeholder="E-mail institucional" value={novoProf.email} onChange={e => setNovoProf({...novoProf, email:e.target.value})} />
          <input className="field-input" type="password" placeholder="Senha inicial" value={novoProf.senha} onChange={e => setNovoProf({...novoProf, senha:e.target.value})} />
          <select className="field-input" value={novoProf.turmaPadrao} onChange={e => setNovoProf({...novoProf, turmaPadrao:e.target.value})}>
            <option value="">Turma padrão (opcional)</option>
            {turmas.map(t => <option key={t}>{t}</option>)}
          </select>
          <button className="btn-primario" onClick={handleCadastrarProfessor}>Cadastrar</button>
          <div style={{ marginTop:20 }}>
            <div className="card-titulo" style={{ marginBottom:8 }}>Professores cadastrados</div>
            {professores.map(p => (
              <div key={p.id} className="aluno-row">
                <div className="avatar-mini">{p.nome.split(" ").map(w => w[0]).join("").slice(0,2).toUpperCase()}</div>
                <div style={{ flex:1 }}>
                  <div className="aluno-nome">{p.nome}</div>
                  <div className="texto-secundario" style={{ fontSize:11 }}>{p.email} · turma: {p.turmaPadrao || "—"}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {aba === 2 && (
        <div className="card">
          <div className="card-titulo">Alunos com isenção médica</div>
          <p className="texto-secundario" style={{ marginBottom:12 }}>Alunos isentos aparecem sinalizados no dashboard de todos os professores.</p>
          {!isencoes.length && <p className="vazio">Nenhuma isenção cadastrada.</p>}
          {isencoes.map(a => (
            <div key={a.id} className="aluno-row">
              <div className="badge badge-medico" style={{ padding:"6px 8px", borderRadius:8, fontSize:16 }}>♥</div>
              <div style={{ flex:1 }}>
                <div className="aluno-nome">{a.nome} <span className="badge badge-cinza">{a.turma}</span></div>
                <div className="texto-secundario" style={{ fontSize:11 }}>{a.motivoMedico}</div>
              </div>
              <button className="btn-perigo-sm" onClick={() => toggleIsencao(a.id, false, "")}>Remover</button>
            </div>
          ))}
          <div style={{ marginTop:20, borderTop:"0.5px solid var(--borda)", paddingTop:16 }}>
            <div className="card-titulo" style={{ marginBottom:8 }}>Adicionar isenção manualmente</div>
            <AddIsencaoForm alunos={alunos} onSalvar={toggleIsencao} />
          </div>
        </div>
      )}

      {aba === 3 && (
        <div className="card">
          <div className="card-header">
            <span className="card-titulo">Relatório — {new Date().toLocaleDateString("pt-BR")}</span>
            <button className="btn-nav" onClick={exportarCSV}>Exportar CSV</button>
          </div>
          <p className="texto-secundario" style={{ marginBottom:12 }}>
            Total de saídas hoje: <strong>{relatorio.reduce((s,r) => s + r.total, 0)}</strong>
          </p>
          {!relatorio.length && <p className="vazio">Nenhuma saída registrada hoje.</p>}
          {relatorio.sort((a,b) => b.total - a.total).map(r => (
            <div key={r.id} className="aluno-row">
              <span className="texto-secundario" style={{ minWidth:40, fontSize:12 }}>{r.turma}</span>
              <span className="aluno-nome" style={{ flex:1 }}>
                {r.nomeAluno}{r.isencaoMedica && <span className="badge badge-medico">♥</span>}
              </span>
              <span className={`contagem-pill ${r.total >= 5 ? "nivel-alto" : r.total >= 3 ? "nivel-medio" : "nivel-baixo"}`}>{r.total}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function AddIsencaoForm({ alunos, onSalvar }) {
  const [alunoId, setAlunoId] = useState("");
  const [motivo, setMotivo] = useState("");
  async function handleSalvar() {
    if (!alunoId || !motivo) return alert("Selecione o aluno e informe o motivo.");
    await onSalvar(alunoId, true, motivo);
    setAlunoId(""); setMotivo("");
  }
  return (
    <>
      <select className="field-input" value={alunoId} onChange={e => setAlunoId(e.target.value)}>
        <option value="">Selecione o aluno…</option>
        {alunos.filter(a => !a.isencaoMedica).map(a => <option key={a.id} value={a.id}>{a.nome} ({a.turma})</option>)}
      </select>
      <input className="field-input" placeholder="Motivo (ex: diabetes, bexiga neurogênica)" value={motivo} onChange={e => setMotivo(e.target.value)} />
      <button className="btn-primario" onClick={handleSalvar}>Salvar isenção</button>
    </>
  );
}
