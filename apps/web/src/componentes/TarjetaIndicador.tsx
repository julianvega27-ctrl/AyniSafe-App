import type { VariacionIndicador } from '../api/cliente';
import { Icono, type NombreIcono } from './iconos';

/**
 * Tarjeta de cifra del Dashboard (DESIGN.md, «Dashboard del administrador», propuesta del 07/12/2026):
 * icono decorativo en un recuadro tintado, etiqueta, cifra, nota y, si hay, la variacion frente al periodo
 * anterior. La variacion siempre va escrita (signo y porcentaje) y su sentido se lee en texto: el color
 * solo acompaña. `compacta` es la variante de «Indicadores complementarios».
 */
export function TarjetaIndicador({
  etiqueta,
  valor,
  nota,
  icono,
  tono = 'info',
  variacion,
  compacta = false,
}: {
  etiqueta: string;
  valor: string;
  nota: string;
  icono: NombreIcono;
  /** Fondo del recuadro del icono: informativo o de aviso (tokens de Mensaje). */
  tono?: 'info' | 'aviso';
  variacion?: VariacionIndicador;
  compacta?: boolean;
}) {
  return (
    <div className={`kpi${compacta ? ' kpi--compacta' : ''}`}>
      <span className={`kpi__icono kpi__icono--${tono}`} aria-hidden="true">
        <Icono nombre={icono} />
      </span>
      <span className="kpi__etiqueta">{etiqueta}</span>
      <span className="kpi__fila">
        <strong className="kpi__valor">{valor}</strong>
        {variacion ? <Variacion v={variacion} /> : null}
      </span>
      <small className="kpi__nota">{nota}</small>
    </div>
  );
}

function Variacion({ v }: { v: VariacionIndicador }) {
  const anterior = v.anterior.toLocaleString('es-PE');
  if (v.porcentaje === null) {
    return (
      <span className="variacion variacion--igual">
        Sin base<span className="solo-lectores">: el periodo anterior no tuvo casos para comparar</span>
      </span>
    );
  }
  const sentido = v.porcentaje > 0 ? 'sube' : v.porcentaje < 0 ? 'baja' : 'igual';
  const texto = `${v.porcentaje > 0 ? '+' : ''}${v.porcentaje.toLocaleString('es-PE')} %`;
  return (
    <span className={`variacion variacion--${sentido}`}>
      {sentido === 'igual' ? null : <Icono nombre={sentido} />}
      {texto}
      <span className="solo-lectores"> frente al periodo anterior ({anterior})</span>
    </span>
  );
}
