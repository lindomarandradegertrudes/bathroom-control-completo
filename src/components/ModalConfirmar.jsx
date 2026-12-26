export default function ModalConfirmar({ aluno, contagemHoje, ultimaHora, avisos = [], onConfirmar, onCancelar }) {
  return (
    <div className="modal-overlay" onClick={onCancelar}>
      <div className="modal-box" onClick={e => e.stopPropagation()}>
        <h3 className="modal-titulo">Registrar saída ao banheiro</h3>
        <p className="modal-corpo">
          <strong>{aluno.nome}</strong><br />
          <span className="texto-secundario">
            {contagemHoje} saída{contagemHoje !== 1 ? "s" : ""} hoje
            {ultimaHora && <span> · última às <strong>{ultimaHora}</strong></span>}
          </span>
          {aluno.isencaoMedica && <span className="badge badge-medico" style={{ marginLeft:8 }}>♥ isenção médica</span>}
        </p>
        {avisos.length > 0 && (
          <div className="aviso-limite">
            <strong>⚠️ Não libere o aluno agora</strong>
            {avisos.map((a, i) => <div key={i}>{a}</div>)}
          </div>
        )}
        <div className="modal-acoes">
          <button className="btn-nav" onClick={onCancelar}>Cancelar</button>
          <button className="btn-primario" onClick={onConfirmar}
            style={avisos.length > 0 ? { background:"var(--vermelho)" } : {}}>
            {avisos.length > 0 ? "Liberar mesmo assim" : "Confirmar saída"}
          </button>
        </div>
      </div>
    </div>
  );
}
