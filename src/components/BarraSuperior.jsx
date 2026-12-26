export default function BarraSuperior({ titulo, subtitulo, ao_vivo, children }) {
  return (
    <div className="barra-superior">
      <div>
        <h2 className="barra-titulo">{titulo}</h2>
        <p className="barra-sub">{ao_vivo && <span className="live-dot" />}{subtitulo}</p>
      </div>
      <div className="barra-acoes">{children}</div>
    </div>
  );
}
