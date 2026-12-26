import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { collection, query, where, onSnapshot } from "firebase/firestore";
import { db } from "../firebase";
import { useAuth } from "../hooks/useAuth";
import { useBanheiro } from "../hooks/useBanheiro";
import ModalConfirmar from "../components/ModalConfirmar";
import CartaoAluno from "../components/CartaoAluno";
import LogSaidas from "../components/LogSaidas";
import BarraSuperior from "../components/BarraSuperior";
import { alunosForaAgora, avisosLiberacao, formatarTempo, LIMITE_ESCOLA, TEMPO_AUSENCIA_MIN } from "../utils/regrasSaida";

export default function Professor() {
  const { profile, logout } = useAuth();
  const [turma, setTurma] = useState(profile?.turmaPadrao || "");
  const [turmasDisponiveis, setTurmasDisponiveis] = useState([]);
  const [alunoSelecionado, setAlunoSelecionado] = useState(null);
  const [registrando, setRegistrando] = useState(false);
  const [contadoresDia, setContadoresDia] = useState({});
  const [ultimasHoras, setUltimasHoras] = useState({});
  const { alunos, saidas, loading, registrarSaida } = useBanheiro(turma);
  const [agora, setAgora] = useState(Date.now());

  // Atualiza a cada segundo para liberar vagas automaticamente quando o tempo de ausência acaba.
  useEffect(() => {
    const t = setInterval(() => setAgora(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    const unsub = onSnapshot(collection(db,"alunos"), snap => {
      const ts = [...new Set(snap.docs.map(d => d.data().turma))].sort();
      setTurmasDisponiveis(ts);
    });
    return unsub;
  }, []);

  useEffect(() => {
    if (!turma) return;
    const diaKey = new Date().toISOString().slice(0,10);
    const q = query(collection(db,"contadores"), where("diaKey","==",diaKey), where("turma","==",turma));
    const unsub = onSnapshot(q, snap => {
      const mapa = {}; const horas = {};
      snap.docs.forEach(d => {
        const dado = d.data();
        mapa[dado.alunoId] = dado.total;
        if (dado.ultimaHora) horas[dado.alunoId] = dado.ultimaHora;
      });
      setContadoresDia(mapa); setUltimasHoras(horas);
    });
    return unsub;
  }, [turma]);

  const saidasHoje = saidas.filter(s => s.turma === turma);
  const totalSaidas = Object.values(contadoresDia).reduce((a,b) => a+b, 0);
  const foraEscola = alunosForaAgora(saidas, agora);
  const foraAgora = foraEscola.filter(f => f.turma === turma);
  const escolaCheia = foraEscola.length >= LIMITE_ESCOLA;
  const avisosAluno = alunoSelecionado ? avisosLiberacao(foraEscola, alunoSelecionado) : [];

  async function handleConfirmar() {
    if (!alunoSelecionado || registrando) return;
    setRegistrando(true);
    try {
      await registrarSaida(alunoSelecionado);
      setAlunoSelecionado(null);
    } catch (erro) {
      alert("Não foi possível registrar a saída: " + erro.message);
    } finally {
      setRegistrando(false);
    }
  }

  return (
    <div className="app-container">
      <BarraSuperior titulo={turma ? `Turma ${turma}` : "Selecione a turma"} subtitulo={profile?.nome || ""} ao_vivo>
        <Link to="/painel" className="btn-nav">Painel geral</Link>
        {profile?.papel === "admin" && <Link to="/admin" className="btn-nav">Administração</Link>}
        <button className="btn-nav" onClick={logout}>Sair</button>
      </BarraSuperior>

      <div className="secao">
        <label className="field-label">Turma atual</label>
        <select className="field-input" value={turma} onChange={e => setTurma(e.target.value)}>
          <option value="">Selecione…</option>
          {turmasDisponiveis.map(t => <option key={t} value={t}>{t}</option>)}
        </select>
      </div>

      {turma && <>
        <div className="stat-grid">
          <div className="stat-card"><div className="stat-num">{alunos.length}</div><div className="stat-label">Alunos</div></div>
          <div className="stat-card stat-azul"><div className="stat-num">{totalSaidas}</div><div className="stat-label">Saídas hoje</div></div>
          <div className="stat-card" style={foraAgora.length > 0 ? {background:"var(--laranja-fundo)"} : {}}>
            <div className="stat-num">{foraAgora.length}</div><div className="stat-label">Fora agora</div>
          </div>
        </div>

        <div className={`banner-vagas ${escolaCheia ? "cheio" : ""}`}>
          <span>
            {escolaCheia
              ? <><strong>⚠️ Não libere agora</strong> · limite atingido</>
              : <>Vagas livres: <strong>{LIMITE_ESCOLA - foraEscola.length}</strong></>}
            {" "}({foraEscola.length}/{LIMITE_ESCOLA} fora na escola)
          </span>
          {foraEscola.length > 0 && (
            <span style={{ fontSize:11 }}>próxima volta em {formatarTempo(Math.min(...foraEscola.map(f => f.restanteSeg)))}</span>
          )}
        </div>
        {foraAgora.length > 0 && (
          <div className="aviso-limite">
            Da sua turma fora agora: {foraAgora.map(f => `${f.nomeAluno} (${formatarTempo(f.restanteSeg)})`).join(", ")}.
            Considera-se de volta após {TEMPO_AUSENCIA_MIN} min.
          </div>
        )}

        <div className="card">
          <div className="card-header">
            <span className="card-titulo">Alunos</span>
            <span className="card-dica">Toque + para registrar saída</span>
          </div>
          {loading ? <p className="vazio">Carregando…</p> : alunos.length === 0 ? <p className="vazio">Nenhum aluno nesta turma.</p> :
            alunos.map(aluno => (
              <CartaoAluno key={aluno.id} aluno={aluno}
                contagem={contadoresDia[aluno.id] || 0}
                ultimaHora={ultimasHoras[aluno.id] || null}
                onRegistrar={() => setAlunoSelecionado(aluno)} />
            ))
          }
        </div>

        <div className="card">
          <div className="card-titulo" style={{ marginBottom:12 }}>Últimas saídas hoje</div>
          <LogSaidas saidas={saidasHoje} />
        </div>
      </>}

      {alunoSelecionado && (
        <ModalConfirmar aluno={alunoSelecionado}
          contagemHoje={contadoresDia[alunoSelecionado.id] || 0}
          ultimaHora={ultimasHoras[alunoSelecionado.id] || null}
          avisos={avisosAluno}
          registrando={registrando}
          onConfirmar={handleConfirmar}
          onCancelar={() => setAlunoSelecionado(null)} />
      )}
    </div>
  );
}
