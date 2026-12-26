export default function CartaoAluno({ aluno, contagem, ultimaHora, onRegistrar }) {
  const nivel = contagem === 0 ? "" : contagem <= 2 ? "nivel-baixo" : contagem <= 4 ? "nivel-medio" : "nivel-alto";
  const iniciais = aluno.nome.split(" ").slice(0,2).map(w => w[0]).join("").toUpperCase();
  return (
    <div className="aluno-row">
      <div className="avatar">{iniciais}</div>
      <div style={{ flex:1 }}>
        <div className="aluno-nome">
          {aluno.numero}. {aluno.nome}
          {aluno.isencaoMedica && <span className="badge badge-medico" title={aluno.motivoMedico}>♥ isenção médica</span>}
        </div>
        <div className="texto-secundario" style={{ fontSize:11 }}>
          {contagem} saída{contagem !== 1 ? "s" : ""} hoje
          {ultimaHora && <span style={{ marginLeft:8 }}>· última: <strong>{ultimaHora}</strong></span>}
        </div>
      </div>
      <span className={`contagem-pill ${nivel}`}>{contagem}</span>
      <button className="btn-mais" onClick={onRegistrar} aria-label={`Registrar saída de ${aluno.nome}`}>+</button>
    </div>
  );
}
