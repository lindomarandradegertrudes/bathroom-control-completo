export default function LogSaidas({ saidas }) {
  if (!saidas || !saidas.length) return <p className="vazio">Nenhuma saída registrada hoje.</p>;
  return (
    <div>
      {saidas.slice(0,10).map(s => (
        <div key={s.id} className="feed-row">
          <span className="feed-hora">
            {s.hora || s.criadoEm?.toDate().toLocaleTimeString("pt-BR",{hour:"2-digit",minute:"2-digit"}) || "--:--"}
          </span>
          <span className="feed-nome">{s.nomeAluno}</span>
          {s.isencaoMedica && <span className="badge badge-medico">♥</span>}
        </div>
      ))}
    </div>
  );
}
