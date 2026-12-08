import type { EstadoIncidente, Prioridad, ResultadoCierre } from '../../api/cliente';
import { Icono, type NombreIcono } from '../../componentes/iconos';
import { ESTADO, RESULTADO } from './etiquetas';

/**
 * Piezas de las listas de incidentes en tarjetas (08/12/2026, DESIGN.md «Listas de incidentes en tarjetas»):
 * cada fila de la tabla se ve como una tarjeta con el icono de la categoria, celdas rotuladas y el estado como
 * chip. La tabla conserva su semantica: los rotulos visibles repiten la cabecera y quedan ocultos a lectores.
 * Todo es decorativo o repite un texto; no hay acciones nuevas.
 */

/** Icono por familia de categoria (catalogo de categorias); una categoria desconocida usa el aviso. */
const ICONO_CATEGORIA: Readonly<Record<string, NombreIcono>> = {
  incendio: 'llama',
  'danos-sismo': 'pulso',
  deslizamiento: 'montana',
  inundacion: 'gota',
  'emergencia-medica': 'cruz',
  'accidente-transito': 'auto',
  robo: 'mascara',
  asalto: 'mascara',
  vandalismo: 'mascara',
  pelea: 'usuarios',
  agresion: 'usuarios',
  violencia: 'usuarios',
  acoso: 'usuarios',
  'actividad-sospechosa': 'ojo',
  'otro-incidente-seguridad': 'escudo',
  'otra-emergencia': 'aviso',
};

/** Icono de la familia de una categoria (tambien en Categorias del administrador). */
export const iconoCategoria = (categoriaId: string): NombreIcono => ICONO_CATEGORIA[categoriaId] ?? 'aviso';

/** El recuadro toma el tono de la prioridad (los roles de la insignia), no uno propio de la categoria. */
const TONO: Readonly<Record<Prioridad, string>> = {
  SIN_EVALUAR: 'pendiente',
  NORMAL: 'normal',
  ALTA: 'alta',
  URGENTE: 'urgente',
};

export function IconoCategoria({ categoriaId, prioridad }: { categoriaId: string; prioridad: Prioridad }) {
  return (
    <span className={`fila-tarjeta__categoria fila-tarjeta__categoria--${TONO[prioridad]}`} aria-hidden="true">
      <Icono nombre={iconoCategoria(categoriaId)} />
    </span>
  );
}

/** Rotulo visible de una celda; la cabecera de la tabla ya lo anuncia a los lectores. */
export function Rotulo({ icono, texto }: { icono?: NombreIcono; texto: string }) {
  return (
    <span className="fila-tarjeta__rotulo" aria-hidden="true">
      {icono ? <Icono nombre={icono} /> : null}
      {texto}
    </span>
  );
}

const CHIP: Readonly<Record<EstadoIncidente, { readonly icono: NombreIcono; readonly tono: string }>> = {
  REGISTRADO: { icono: 'exito', tono: 'exito' },
  EN_REVISION: { icono: 'lupa', tono: 'info' },
  EN_ATENCION: { icono: 'actualizar', tono: 'exito' },
  CERRADO: { icono: 'exito', tono: 'neutro' },
};

/** Estado efectivo como chip; el resultado del cierre va en el mismo texto («Cerrado – Atendido»). */
export function EstadoChip({ estado, resultado }: { estado: EstadoIncidente; resultado?: ResultadoCierre | null }) {
  const c = CHIP[estado] ?? CHIP.REGISTRADO;
  return (
    <span className={`estado-chip estado-chip--${c.tono}`}>
      <Icono nombre={c.icono} />
      {ESTADO[estado] ?? estado}
      {resultado ? ` – ${RESULTADO[resultado]}` : ''}
    </span>
  );
}
