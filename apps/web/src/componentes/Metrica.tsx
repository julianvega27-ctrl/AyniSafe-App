/** Tarjeta de cifra del Dashboard del origen (`.metric`), compartida por Inicio e Indicadores. */
export function Metrica({ etiqueta, valor, nota }: { etiqueta: string; valor: string; nota: string }) {
  return (
    <div className="metric">
      <span>{etiqueta}</span>
      <strong>{valor}</strong>
      <small>{nota}</small>
    </div>
  );
}
