import { useId, useState } from 'react';
import type { GrupoIndicador } from '../api/cliente';
import { Boton } from './Boton';
import { Dialogo } from './Dialogo';
import { Icono, type NombreIcono } from './iconos';

/**
 * Rol visual «gráfico de barras y serie» (DESIGN.md, variante B elegida el 07/12/2026, con la composición
 * del Dashboard del 07/12/2026). Elementos HTML con `role="img"` y un resumen escrito; la tabla equivalente
 * se abre con «Ver como tabla» en la cabecera. Cada barra lleva su cifra escrita: el color nunca es la unica
 * señal. Colores solo por clases y tokens centrales. Las medidas llegan como variables CSS fijadas por CSSOM
 * (`style.setProperty`): la CSP `style-src 'self'` bloquea los atributos `style` en linea, no la escritura
 * por CSSOM.
 */

/** Ref que fija variables CSS en el elemento sin atributo `style` en el marcado. */
function variables(v: Readonly<Record<string, string | number>>) {
  return (el: HTMLElement | null) => {
    if (el) for (const [k, valor] of Object.entries(v)) el.style.setProperty(k, String(valor));
  };
}

export const MENOS_DE_5 = 'Menos de 5';
/** Mas de estos grupos no caben como columnas: el grafico usa barras horizontales en todo ancho. */
const MAX_COLUMNAS = 8;

const cifra = (g: GrupoIndicador): string => ('oculto' in g ? MENOS_DE_5 : g.valor.toLocaleString('es-PE'));
const valorDe = (g: GrupoIndicador): number => ('oculto' in g ? 0 : g.valor);

/** Eje de las barras: tope redondeado y paso de 1, 2 o 5 por potencia de 10, en unas 5 divisiones. */
export function escalaEje(maximo: number): { tope: number; paso: number } {
  if (maximo <= 0) return { tope: 1, paso: 1 };
  const bruto = maximo / 5;
  const potencia = 10 ** Math.floor(Math.log10(bruto));
  const paso = Math.max(1, [1, 2, 5, 10].map((f) => f * potencia).find((p) => p >= bruto) ?? potencia * 10);
  return { tope: Math.ceil(maximo / paso) * paso, paso };
}

/** Eje de la serie: 0, mitad y tope con la mitad entera (hasta 10, el par siguiente; luego, multiplo de 10^n). */
export function escalaSerie(maximo: number): number {
  if (maximo <= 10) return Math.max(2, Math.ceil(maximo / 2) * 2);
  const paso = 10 ** Math.floor(Math.log10(maximo));
  return Math.ceil(maximo / paso) * paso;
}

function resumen(titulo: string, grupos: readonly GrupoIndicador[]): string {
  const visibles = grupos.filter((g): g is GrupoIndicador & { valor: number } => !('oculto' in g));
  if (!visibles.length) return `${titulo}: todas las cifras son menores de 5 y se ocultan.`;
  const mayor = visibles.reduce((a, b) => (b.valor > a.valor ? b : a));
  return `${titulo}: ${grupos.length} grupos; el mayor es ${mayor.nombre} con ${mayor.valor.toLocaleString('es-PE')}. Detalle en la tabla.`;
}

/** Cabecera del grafico: titulo con icono decorativo y, a la derecha, el control de la tabla equivalente. */
function Cabecera({
  id,
  titulo,
  icono,
  tabla,
  emergente,
}: {
  id: string;
  titulo: string;
  icono?: NombreIcono;
  tabla?: { readonly id: string; readonly abierta: boolean; readonly alternar: () => void };
  /** Detalle en una ventana emergente (serie): el boton anuncia que abre un dialogo. */
  emergente?: { readonly texto: string; readonly abrir: () => void };
}) {
  return (
    <div className="panel-heading grafico-cabecera">
      <h2 id={id}>
        {icono ? <Icono nombre={icono} clase="icono grafico-cabecera__icono" /> : null}
        {titulo}
      </h2>
      {tabla ? (
        <button type="button" className="grafico-cabecera__tabla" aria-expanded={tabla.abierta} aria-controls={tabla.id} onClick={tabla.alternar}>
          {tabla.abierta ? 'Ocultar tabla' : 'Ver como tabla'}
          <Icono nombre="sube" />
        </button>
      ) : null}
      {emergente ? (
        <button type="button" className="grafico-cabecera__tabla" aria-haspopup="dialog" onClick={emergente.abrir}>
          {emergente.texto}
          <Icono nombre="sube" />
        </button>
      ) : null}
    </div>
  );
}

const DIAS_CORTOS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];
const DIAS_LARGOS = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'];
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

/**
 * Calendario de la serie diaria (pedido del responsable, 07/12/2026): un mes por tabla, semana desde el
 * lunes, la fecha pequeña en la esquina y la cifra grande en `--color-verde` (un cero, pequeño y suave).
 * Los dias fuera del periodo quedan sin cifra, sobre `--color-fondo`. Cada celda se lee completa
 * («3 de diciembre: 2 incidentes»).
 */
function CalendarioSerie({ grupos }: { grupos: readonly GrupoIndicador[] }) {
  const porFecha = new Map(grupos.map((g) => [g.id, g]));
  const primero = grupos[0]!.id;
  const ultimo = grupos.at(-1)!.id;
  const meses: { anio: number; mes: number }[] = [];
  for (let a = Number(primero.slice(0, 4)), m = Number(primero.slice(5, 7)) - 1; ; ) {
    meses.push({ anio: a, mes: m });
    if (a === Number(ultimo.slice(0, 4)) && m === Number(ultimo.slice(5, 7)) - 1) break;
    m += 1;
    if (m === 12) {
      m = 0;
      a += 1;
    }
  }
  return (
    <div className="calendario-serie">
      {meses.map(({ anio, mes }) => {
        const dias = new Date(Date.UTC(anio, mes + 1, 0)).getUTCDate();
        const desfase = (new Date(Date.UTC(anio, mes, 1)).getUTCDay() + 6) % 7;
        const celdas: (number | null)[] = [...Array<null>(desfase).fill(null), ...Array.from({ length: dias }, (_, i) => i + 1)];
        while (celdas.length % 7) celdas.push(null);
        const semanas = Array.from({ length: celdas.length / 7 }, (_, k) => celdas.slice(k * 7, k * 7 + 7));
        return (
          <table key={`${anio}-${mes}`} className="calendario-serie__mes">
            <caption>
              {MESES[mes]} de {anio}
            </caption>
            <thead>
              <tr>
                {DIAS_CORTOS.map((d, i) => (
                  <th key={d} scope="col" abbr={DIAS_LARGOS[i]}>
                    {d}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {semanas.map((semana, k) => (
                <tr key={k}>
                  {semana.map((dia, i) => {
                    if (dia === null) return <td key={i} className="calendario-serie__vacio" />;
                    const fecha = `${anio}-${String(mes + 1).padStart(2, '0')}-${String(dia).padStart(2, '0')}`;
                    const g = porFecha.get(fecha);
                    if (!g) {
                      return (
                        <td key={i} className="calendario-serie__fuera">
                          <span className="calendario-serie__dia">{dia}</span>
                          <span className="solo-lectores"> de {MESES[mes]}: fuera del periodo</span>
                        </td>
                      );
                    }
                    const oculto = 'oculto' in g;
                    const n = oculto ? null : g.valor;
                    return (
                      <td key={i} className={n ? 'calendario-serie__con' : undefined}>
                        <span className="calendario-serie__dia">{dia}</span>
                        <span className="solo-lectores"> de {MESES[mes]}: </span>
                        <span className={`calendario-serie__cifra${n === 0 ? ' calendario-serie__cifra--cero' : ''}`} aria-hidden={oculto || undefined}>
                          {oculto ? '<5' : n!.toLocaleString('es-PE')}
                        </span>
                        <span className="solo-lectores">{oculto ? `${MENOS_DE_5.toLowerCase()} incidentes` : n === 1 ? ' incidente' : ' incidentes'}</span>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        );
      })}
    </div>
  );
}

function TablaEquivalente({ id, abierta, titulo, grupos, encabezado }: { id: string; abierta: boolean; titulo: string; grupos: readonly GrupoIndicador[]; encabezado: string }) {
  return (
    <div id={id} className="grafico__tabla" hidden={!abierta}>
      <table>
        <caption className="solo-lectores">{titulo}</caption>
        <thead>
          <tr>
            <th scope="col">{encabezado}</th>
            <th scope="col">Incidentes</th>
          </tr>
        </thead>
        <tbody>
          {grupos.map((g) => (
            <tr key={g.id}>
              <th scope="row">{g.nombre}</th>
              <td>{cifra(g)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function useTabla() {
  const id = useId();
  const [abierta, setAbierta] = useState(false);
  return { id, abierta, alternar: () => setAbierta((v) => !v) };
}

export function GraficoBarras({
  titulo,
  grupos,
  encabezado = 'Grupo',
  claseDe,
  icono,
  horizontal: forzarHorizontal = false,
  rotulo,
  vacio = 'Sin incidentes en este periodo.',
}: {
  titulo: string;
  grupos: readonly GrupoIndicador[];
  encabezado?: string;
  /** Variante B: clase de color por grupo (distribución por prioridad). */
  claseDe?: (g: GrupoIndicador) => string | undefined;
  icono?: NombreIcono;
  /** Barras horizontales en todo ancho, para nombres largos (categorías). */
  horizontal?: boolean;
  /** Rotulo corto bajo la barra (p. ej. «Lun»); la tabla y el resumen conservan el nombre completo. */
  rotulo?: (g: GrupoIndicador) => string;
  vacio?: string;
}) {
  const id = useId();
  const tabla = useTabla();
  const { tope, paso } = escalaEje(Math.max(0, ...grupos.map(valorDe)));
  const horizontal = forzarHorizontal || grupos.length > MAX_COLUMNAS;
  const marcas = Array.from({ length: Math.round(tope / paso) + 1 }, (_, k) => tope - k * paso);
  return (
    <section className="panel" aria-labelledby={id}>
      <Cabecera id={id} titulo={titulo} icono={icono} tabla={grupos.length ? tabla : undefined} />
      {grupos.length ? (
        <>
          <div
            className={`grafico${horizontal ? ' grafico--horizontal' : ''}`}
            role="img"
            aria-label={resumen(titulo, grupos)}
            ref={variables({ '--n': grupos.length, '--pasos': Math.round(tope / paso) })}
          >
            <div className="grafico__eje" aria-hidden="true">
              <div className="grafico__escala">
                {marcas.map((m) => (
                  <span key={m} className="grafico__marca" ref={variables({ '--t': `${(m / tope) * 100}%` })}>
                    {m.toLocaleString('es-PE')}
                  </span>
                ))}
              </div>
            </div>
            {grupos.map((g, i) => {
              const oculto = 'oculto' in g;
              const proporcion = oculto ? 0 : Math.round((g.valor / tope) * 1000) / 10;
              const extra = claseDe?.(g);
              return (
                <div key={g.id} className="grafico__fila" ref={variables({ '--i': i + 1 })} aria-hidden="true">
                  <div className="grafico__pista">
                    <span
                      className={`grafico__barra${oculto ? ' grafico__barra--oculta' : ''}${extra ? ` ${extra}` : ''}`}
                      ref={variables({ '--v': `${proporcion}%` })}
                    >
                      <span className="grafico__valor">{cifra(g)}</span>
                    </span>
                  </div>
                  <span className="grafico__etiqueta">{rotulo ? rotulo(g) : g.nombre}</span>
                </div>
              );
            })}
          </div>
          <TablaEquivalente id={tabla.id} abierta={tabla.abierta} titulo={titulo} grupos={grupos} encabezado={encabezado} />
        </>
      ) : (
        <p className="empty">{vacio}</p>
      )}
    </section>
  );
}

/**
 * Serie temporal: linea de 2px en `--color-verde` con puntos y el area bajo la linea en
 * `--color-info-fondo`; eje con 0, la mitad y el tope. Una cifra oculta (operador) corta la linea: no se
 * inventa su valor.
 */
export function GraficoSerie({ titulo, unidad, grupos }: { titulo: string; unidad: 'dia' | 'semana'; grupos: readonly GrupoIndicador[] }) {
  const id = useId();
  const idDialogo = useId();
  const [detalle, setDetalle] = useState(false);
  const total = grupos.reduce((t, g) => t + valorDe(g), 0);
  if (!grupos.length || total === 0) {
    return (
      <section className="panel" aria-labelledby={id}>
        <Cabecera id={id} titulo={titulo} icono="tendencia" />
        <p className="empty">Sin incidentes en este periodo.</p>
      </section>
    );
  }
  const tope = escalaSerie(Math.max(...grupos.map(valorDe)));
  const x = (i: number) => (grupos.length === 1 ? 50 : (i / (grupos.length - 1)) * 100);
  const y = (v: number) => 100 - (v / tope) * 100;
  // Tramos de puntos consecutivos visibles.
  const tramos: { i: number; v: number }[][] = [[]];
  grupos.forEach((g, i) => {
    if ('oculto' in g) tramos.push([]);
    else tramos.at(-1)!.push({ i, v: g.valor });
  });
  const dibujables = tramos.filter((t) => t.length > 1);
  const mayor = grupos.reduce<GrupoIndicador | null>((a, g) => ('oculto' in g ? a : !a || 'oculto' in a || g.valor > a.valor ? g : a), null);
  const etiquetaResumen = `${titulo}, ${unidad === 'dia' ? 'por día' : 'por semana'}: ${grupos.length} ${unidad === 'dia' ? 'días' : 'semanas'}${
    mayor && !('oculto' in mayor) ? `; máximo ${mayor.valor.toLocaleString('es-PE')} el ${mayor.nombre}` : ''
  }. Detalle en la tabla.`;

  return (
    <section className="panel" aria-labelledby={id}>
      <Cabecera
        id={id}
        titulo={titulo}
        icono="tendencia"
        emergente={{ texto: unidad === 'dia' ? 'Ver calendario' : 'Ver como tabla', abrir: () => setDetalle(true) }}
      />
      <div className="grafico-serie" role="img" aria-label={etiquetaResumen}>
        <div className="grafico-serie__escala" aria-hidden="true">
          <span className="grafico-serie__marca grafico-serie__marca--tope">{tope.toLocaleString('es-PE')}</span>
          <span className="grafico-serie__marca grafico-serie__marca--mitad">{(tope / 2).toLocaleString('es-PE')}</span>
          <span className="grafico-serie__marca grafico-serie__marca--cero">0</span>
        </div>
        <div className="grafico-serie__area" aria-hidden="true">
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" focusable="false">
            {dibujables.map((t, k) => (
              <polygon
                key={`a${k}`}
                className="grafico-serie__relleno"
                points={`${x(t[0]!.i)},100 ${t.map((p) => `${x(p.i)},${y(p.v)}`).join(' ')} ${x(t.at(-1)!.i)},100`}
              />
            ))}
            {dibujables.map((t, k) => (
              <polyline key={k} points={t.map((p) => `${x(p.i)},${y(p.v)}`).join(' ')} className="grafico-serie__linea" vectorEffect="non-scaling-stroke" />
            ))}
          </svg>
          {grupos.map((g, i) =>
            'oculto' in g ? null : (
              <span key={g.id} className="grafico-serie__punto" ref={variables({ '--x': `${x(i)}%`, '--y': `${100 - y(g.valor)}%` })} />
            ),
          )}
        </div>
        <div className="grafico-serie__eje" aria-hidden="true">
          <span>{grupos[0]!.nombre}</span>
          <span>{grupos.at(-1)!.nombre}</span>
        </div>
      </div>
      {detalle ? (
        // Ventana emergente (07/12/2026): el detalle ya no estira la tarjeta. Por dia, calendario; por semana, tabla.
        <Dialogo tituloId={idDialogo} ocupado={false} onCerrar={() => setDetalle(false)} clase="dialogo--calendario">
          <div className="dialogo-calendario__cabecera">
            <h3 id={idDialogo}>{titulo}</h3>
            <Boton variante="secundario" onClick={() => setDetalle(false)}>
              Cerrar
            </Boton>
          </div>
          <p className="dialogo-calendario__nota">
            {unidad === 'dia' ? 'Incidentes registrados cada día, en hora de Perú.' : 'Incidentes registrados cada semana (desde el lunes), en hora de Perú.'}
          </p>
          {unidad === 'dia' ? (
            <CalendarioSerie grupos={grupos} />
          ) : (
            <TablaEquivalente id={`${idDialogo}-tabla`} abierta titulo={titulo} grupos={grupos} encabezado="Semana" />
          )}
        </Dialogo>
      ) : null}
    </section>
  );
}
