import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { collection, query, where, onSnapshot, orderBy } from "firebase/firestore";
import { getFunctions, httpsCallable } from "firebase/functions";
import { db } from "../firebase";
import { useAuth } from "../hooks/useAuth";
import { useContadoresDia } from "../hooks/useBanheiro";
import BarraSuperior from "../components/BarraSuperior";
import { alunosForaAgora, formatarTempo, LIMITE_ESCOLA } from "../utils/regrasSaida";

export default function Painel() {
  const { profile, logout } = useAuth();
  const contadores = useContadoresDia();
  const [alunos, setAlunos] = useState([]);
  const [filtroBusca, setFiltroBusca] = useState("");
  const [filtroTurma, setFiltroTurma] = useState("");
  const [saidasHoje, setSaidasHoje] = useState([]);
  const [agora, setAgora] = useState(Date.now());
  const [modalAberto, setModalAberto] = useState(false);
  const [tipoRel, setTipoRel] = useState("Semanal");
  const [dataInicio, setDataInicio] = useState(() => {
    const hoje = new Date();
    const segunda = new Date(hoje);
    segunda.setDate(hoje.getDate() - ((hoje.getDay() + 6) % 7));
    return segunda.toISOString().slice(0, 10);
  });
  const [dataFim, setDataFim] = useState(() => new Date().toISOString().slice(0, 10));
  const [statusRel, setStatusRel] = useState(null);
  const [carregandoEmail, setCarregandoEmail] = useState(false);
  const [carregandoPDF, setCarregandoPDF] = useState(false);

  useEffect(() => {
    const q = query(collection(db,"alunos"), where("ativo","==",true), orderBy("turma"), orderBy("numero"));
    const unsub = onSnapshot(q, snap => setAlunos(snap.docs.map(d => ({ id: d.id, ...d.data() }))));
    return unsub;
  }, []);

  useEffect(() => {
    const diaKey = new Date().toISOString().slice(0, 10);
    const q = query(collection(db,"saidas"), where("diaKey","==",diaKey), orderBy("criadoEm","desc"));
    const unsub = onSnapshot(q, snap => setSaidasHoje(snap.docs.map(d => ({ id: d.id, ...d.data() }))));
    return unsub;
  }, []);

  useEffect(() => {
    const t = setInterval(() => setAgora(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  const ultimasSaidas = saidasHoje.slice(0, 20);
  const foraEscola = alunosForaAgora(saidasHoje, agora);
  const escolaCheia = foraEscola.length >= LIMITE_ESCOLA;

  const mapaContadores = {}; const mapaUltimaHora = {};
  contadores.forEach(c => { mapaContadores[c.alunoId] = c.total; if (c.ultimaHora) mapaUltimaHora[c.alunoId] = c.ultimaHora; });

  const turmas = [...new Set(alunos.map(a => a.turma))].sort();
  const alunosFiltrados = alunos.filter(a => (!filtroTurma || a.turma === filtroTurma) && (!filtroBusca || a.nome.toLowerCase().includes(filtroBusca.toLowerCase())));
  const turmasVisiveis = [...new Set(alunosFiltrados.map(a => a.turma))].sort();
  const totalGeralSaidas = contadores.reduce((s,c) => s + c.total, 0);

  function nivelContagem(n) { return n === 0 ? "" : n <= 2 ? "nivel-baixo" : n <= 4 ? "nivel-medio" : "nivel-alto"; }

  function abrirModal(tipo) {
    setTipoRel(tipo); setStatusRel(null);
    const hoje = new Date();
    if (tipo === "Semanal") {
      const segunda = new Date(hoje); segunda.setDate(hoje.getDate() - ((hoje.getDay() + 6) % 7));
      setDataInicio(segunda.toISOString().slice(0, 10));
    } else {
      setDataInicio(new Date(hoje.getFullYear(), hoje.getMonth(), 1).toISOString().slice(0, 10));
    }
    setDataFim(hoje.toISOString().slice(0, 10));
    setModalAberto(true);
  }

  async function baixarPDF() {
    setCarregandoPDF(true); setStatusRel(null);
    try {
      const fn = httpsCallable(getFunctions(undefined,"southamerica-east1"), "gerarPDFManual");
      const result = await fn({ tipo: tipoRel, dataInicio, dataFim });
      const base64 = result.data.pdf;
      const byteChars = atob(base64);
      const blob = new Blob([new Uint8Array([...byteChars].map(c => c.charCodeAt(0)))], { type: "application/pdf" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a"); a.href = url;
      a.download = `relatorio_${tipoRel.toLowerCase()}_${dataInicio}.pdf`; a.click();
      URL.revokeObjectURL(url);
      setStatusRel({ ok: true, msg: "✅ PDF baixado com sucesso!" });
    } catch (err) { setStatusRel({ ok: false, msg: "❌ Erro: " + err.message }); }
    finally { setCarregandoPDF(false); }
  }

  async function enviarEmail() {
    setCarregandoEmail(true); setStatusRel(null);
    try {
      const fn = httpsCallable(getFunctions(undefined,"southamerica-east1"), "enviarRelatorioManual");
      await fn({ tipo: tipoRel, dataInicio, dataFim });
      setStatusRel({ ok: true, msg: "✅ Relatório enviado por e-mail!" });
    } catch (err) { setStatusRel({ ok: false, msg: "❌ Erro: " + err.message }); }
    finally { setCarregandoEmail(false); }
  }

  return (
    <div className="app-container">
      <BarraSuperior titulo="Painel geral" subtitulo="Todas as turmas" ao_vivo>
        <button className="btn-nav" onClick={() => abrirModal("Semanal")} style={{ background:"var(--verde-fundo)", color:"var(--verde)", borderColor:"transparent" }}>📊 Semanal</button>
        <button className="btn-nav" onClick={() => abrirModal("Mensal")} style={{ background:"var(--azul-fundo)", color:"var(--azul)", borderColor:"transparent" }}>📈 Mensal</button>
        <Link to="/professor" className="btn-nav">Minha turma</Link>
        <button className="btn-nav" onClick={logout}>Sair</button>
      </BarraSuperior>

      {modalAberto && (
        <div className="modal-overlay" onClick={() => setModalAberto(false)}>
          <div className="modal-box" style={{ maxWidth:360 }} onClick={e => e.stopPropagation()}>
            <h3 className="modal-titulo">Relatório {tipoRel}</h3>
            <div style={{ display:"flex", gap:8, marginBottom:12 }}>
              <div style={{ flex:1 }}><label className="field-label">De</label><input type="date" className="field-input" value={dataInicio} onChange={e => setDataInicio(e.target.value)} /></div>
              <div style={{ flex:1 }}><label className="field-label">Até</label><input type="date" className="field-input" value={dataFim} onChange={e => setDataFim(e.target.value)} /></div>
            </div>
            <button className="btn-primario" style={{ marginBottom:8, background:"#0F6E56" }} onClick={baixarPDF} disabled={carregandoPDF}>
              {carregandoPDF ? "Gerando PDF…" : "⬇️ Baixar PDF"}
            </button>
            <button className="btn-primario" onClick={enviarEmail} disabled={carregandoEmail}>
              {carregandoEmail ? "Enviando…" : "📤 Enviar por e-mail"}
            </button>
            {statusRel && <p className={statusRel.ok ? "msg-ok" : "msg-erro"} style={{ marginTop:8 }}>{statusRel.msg}</p>}
            <div className="modal-acoes" style={{ marginTop:12 }}>
              <button className="btn-nav" onClick={() => setModalAberto(false)}>Fechar</button>
            </div>
          </div>
        </div>
      )}

      <div className="stat-grid" style={{ gridTemplateColumns:"repeat(3,1fr)" }}>
        <div className="stat-card"><div className="stat-num">{alunos.length}</div><div className="stat-label">Alunos monitorados</div></div>
        <div className="stat-card stat-azul"><div className="stat-num">{totalGeralSaidas}</div><div className="stat-label">Saídas hoje (total)</div></div>
        <div className="stat-card"><div className="stat-num">{turmas.length}</div><div className="stat-label">Turmas ativas</div></div>
      </div>

      <div className={`banner-vagas ${escolaCheia ? "cheio" : ""}`}>
        <span>
          {escolaCheia
            ? <><strong>⚠️ Limite atingido</strong> · não liberar agora</>
            : <>Vagas livres: <strong>{LIMITE_ESCOLA - foraEscola.length}</strong></>}
          {" "}({foraEscola.length}/{LIMITE_ESCOLA} fora na escola)
        </span>
        {foraEscola.length > 0 && (
          <span style={{ fontSize:11 }}>
            {foraEscola.map(f => `${f.nomeAluno} (${f.turma}, ${formatarTempo(f.restanteSeg)})`).join(" · ")}
          </span>
        )}
      </div>

      <div className="filtros-row">
        <select className="field-input" value={filtroTurma} onChange={e => setFiltroTurma(e.target.value)} style={{ flex:1 }}>
          <option value="">Todas as turmas</option>
          {turmas.map(t => <option key={t} value={t}>{t}</option>)}
        </select>
        <input className="field-input" placeholder="Buscar aluno…" value={filtroBusca} onChange={e => setFiltroBusca(e.target.value)} style={{ flex:2 }} />
      </div>

      {turmasVisiveis.map(turma => {
        const alunosTurma = alunosFiltrados.filter(a => a.turma === turma);
        return (
          <div key={turma} className="card">
            <div className="card-header">
              <span className="card-titulo">Turma {turma}</span>
              <span className="badge badge-cinza">{alunosTurma.reduce((s,a) => s + (mapaContadores[a.id] || 0), 0)} saídas</span>
            </div>
            <div style={{ display:"flex", gap:10, padding:"4px 0 6px", borderBottom:"0.5px solid var(--borda)", fontSize:11, color:"var(--texto-sec)", fontWeight:600 }}>
              <div style={{ width:28 }}></div><div style={{ flex:1 }}>Aluno</div>
              <div style={{ minWidth:50, textAlign:"center" }}>Saídas</div>
              <div style={{ minWidth:60, textAlign:"center" }}>Última</div>
            </div>
            {alunosTurma.map(aluno => {
              const total = mapaContadores[aluno.id] || 0;
              const ultima = mapaUltimaHora[aluno.id] || null;
              return (
                <div key={aluno.id} className="aluno-row-painel">
                  <div className="avatar-mini">{aluno.nome.split(" ").slice(0,2).map(w => w[0]).join("").toUpperCase()}</div>
                  <span className="aluno-nome-painel">
                    {aluno.nome}
                    {aluno.isencaoMedica && <span className="badge badge-medico" title={aluno.motivoMedico}>♥</span>}
                  </span>
                  <span className={`contagem-pill ${nivelContagem(total)}`} style={{ minWidth:50, textAlign:"center" }}>{total}</span>
                  <span style={{ minWidth:60, textAlign:"center", fontSize:12, color: ultima ? "var(--texto)" : "var(--texto-sec)", fontWeight: ultima ? 600 : 400 }}>{ultima || "—"}</span>
                </div>
              );
            })}
          </div>
        );
      })}

      <div className="card">
        <div className="card-titulo" style={{ marginBottom:10 }}>Feed de saídas — tempo real</div>
        {ultimasSaidas.length === 0 ? <p className="vazio">Nenhuma saída registrada hoje.</p> :
          ultimasSaidas.map(s => (
            <div key={s.id} className="feed-row">
              <span className="feed-hora">{s.hora || s.criadoEm?.toDate().toLocaleTimeString("pt-BR",{hour:"2-digit",minute:"2-digit"}) || "--:--"}</span>
              <span className="feed-nome">{s.nomeAluno}</span>
              <span className="badge badge-cinza">{s.turma}</span>
              {s.isencaoMedica && <span className="badge badge-medico">♥</span>}
              <span className="feed-prof">por {s.professor}</span>
            </div>
          ))
        }
      </div>
    </div>
  );
}
