import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import { Icono } from './iconos';
import { useDesplegable } from './useDesplegable';

/**
 * Selector de periodo con calendario: un solo control que despliega un calendario, se elige el inicio y el
 * final, y el filtro se aplica al elegir el final. Los dias son texto `yyyy-mm-dd` (dia calendario de Peru);
 * la aritmetica usa UTC para no depender de la zona del navegador. Nada se guarda en el navegador.
 */

const DIA_MS = 86_400_000;
const FORMATO = /^\d{4}-\d{2}-\d{2}$/;

const aMs = (d: string): number => {
  const [y, m, dd] = d.split('-').map(Number);
  return Date.UTC(y ?? 1970, (m ?? 1) - 1, dd ?? 1);
};
const deMs = (ms: number): string => new Date(ms).toISOString().slice(0, 10);
const sumar = (d: string, n: number): string => deMs(aMs(d) + n * DIA_MS);
const primeroDelMes = (d: string): string => `${d.slice(0, 8)}01`;
const diasDelMes = (d: string): number => {
  const [y, m] = d.split('-').map(Number);
  return new Date(Date.UTC(y ?? 1970, m ?? 1, 0)).getUTCDate();
};
/** Lunes = 0 ... domingo = 6. */
const diaSemana = (d: string): number => (new Date(aMs(d)).getUTCDay() + 6) % 7;
const mover = (d: string, meses: number): string => {
  const [y, m, dd] = d.split('-').map(Number);
  const base = deMs(Date.UTC(y ?? 1970, (m ?? 1) - 1 + meses, 1));
  return `${base.slice(0, 8)}${String(Math.min(dd ?? 1, diasDelMes(base))).padStart(2, '0')}`;
};

const formato = (opciones: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('es-PE', { timeZone: 'UTC', ...opciones });
const LARGA = formato({ weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
const CORTA = formato({ day: 'numeric', month: 'short', year: 'numeric' });
const MES = formato({ month: 'long', year: 'numeric' });
const DIA_LIMA = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Lima', year: 'numeric', month: '2-digit', day: '2-digit' });

const legible = (formateador: Intl.DateTimeFormat, d: string): string => formateador.format(new Date(aMs(d)));
const SEMANA = [
  ['L', 'lunes'],
  ['M', 'martes'],
  ['M', 'miércoles'],
  ['J', 'jueves'],
  ['V', 'viernes'],
  ['S', 'sábado'],
  ['D', 'domingo'],
] as const;

interface Props {
  readonly etiqueta: string;
  readonly desde: string;
  readonly hasta: string;
  /** Maximo de dias del periodo (ambos extremos incluidos). */
  readonly maxDias: number;
  readonly onChange: (desde: string, hasta: string) => void;
  /** Texto cuando no hay periodo elegido. */
  readonly vacio?: string;
  /** `dia`: se elige una sola fecha (en `desde`; `onChange` recibe la misma fecha dos veces). */
  readonly modo?: 'rango' | 'dia';
  readonly error?: string;
}

export function SelectorPeriodo({ etiqueta, desde, hasta, maxDias, onChange, vacio, modo = 'rango', error }: Props) {
  const unDia = modo === 'dia';
  const textoVacio = vacio ?? (unDia ? 'Elegir fecha' : 'Últimos 7 días');
  const { abierto, setAbierto, area, disparador } = useDesplegable();
  const id = useId();
  const [inicio, setInicio] = useState('');
  const [fin, setFin] = useState('');
  const [previa, setPrevia] = useState('');
  const [mes, setMes] = useState('');
  const [foco, setFoco] = useState('');
  const moverFoco = useRef(false);

  const validoDesde = FORMATO.test(desde) ? desde : '';
  const validoHasta = unDia ? '' : FORMATO.test(hasta) ? hasta : '';
  const texto =
    unDia && validoDesde
      ? legible(CORTA, validoDesde)
      : validoDesde && validoHasta
      ? `${legible(CORTA, validoDesde)} – ${legible(CORTA, validoHasta)}`
      : validoDesde
        ? `Desde ${legible(CORTA, validoDesde)}`
        : validoHasta
          ? `Hasta ${legible(CORTA, validoHasta)}`
          : '';

  function alternar() {
    if (abierto) return setAbierto(false);
    const hoy = DIA_LIMA.format(new Date());
    const punto = validoDesde || validoHasta || hoy;
    setInicio(validoDesde);
    setFin(validoHasta);
    setPrevia('');
    setFoco(punto);
    setMes(primeroDelMes(punto));
    moverFoco.current = true;
    setAbierto(true);
  }

  // Lleva el foco al dia activo al abrir y tras cada movimiento con teclado.
  useEffect(() => {
    if (!abierto || !moverFoco.current) return;
    moverFoco.current = false;
    area.current?.querySelector<HTMLElement>(`[data-dia="${foco}"]`)?.focus();
  }, [abierto, foco, mes, area]);

  const eligiendoFin = !unDia && inicio !== '' && fin === '';
  const habilitado = (d: string): boolean => !eligiendoFin || Math.abs(aMs(d) - aMs(inicio)) <= (maxDias - 1) * DIA_MS;

  function elegir(d: string) {
    setFoco(d);
    if (!habilitado(d)) return;
    if (unDia) {
      onChange(d, d);
      setAbierto(false);
      disparador.current?.focus();
    } else if (eligiendoFin) {
      const [a, b] = d < inicio ? [d, inicio] : [inicio, d];
      setInicio(a);
      setFin(b);
      onChange(a, b);
      setAbierto(false);
      disparador.current?.focus();
    } else {
      setInicio(d);
      setFin('');
      setPrevia('');
    }
  }

  function teclado(e: KeyboardEvent) {
    const paso: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };
    let nuevo: string | null = null;
    if (e.key in paso) nuevo = sumar(foco, paso[e.key]!);
    else if (e.key === 'Home') nuevo = sumar(foco, -diaSemana(foco));
    else if (e.key === 'End') nuevo = sumar(foco, 6 - diaSemana(foco));
    else if (e.key === 'PageUp') nuevo = mover(foco, e.shiftKey ? -12 : -1);
    else if (e.key === 'PageDown') nuevo = mover(foco, e.shiftKey ? 12 : 1);
    if (!nuevo) return;
    e.preventDefault();
    moverFoco.current = true;
    setFoco(nuevo);
    setMes(primeroDelMes(nuevo));
  }

  function irAMes(delta: number) {
    const nuevo = mover(foco || mes, delta);
    setMes(primeroDelMes(nuevo));
    setFoco(nuevo);
  }

  const hoy = DIA_LIMA.format(new Date());
  const extremoA = unDia ? '' : inicio;
  const extremoB = fin || (eligiendoFin ? previa : '');
  const [bajo, alto] = extremoA && extremoB ? (extremoA <= extremoB ? [extremoA, extremoB] : [extremoB, extremoA]) : ['', ''];

  const celdas: (string | null)[] = mes
    ? [...Array.from({ length: diaSemana(mes) }, () => null), ...Array.from({ length: diasDelMes(mes) }, (_, i) => sumar(mes, i))]
    : [];
  while (celdas.length % 7 !== 0) celdas.push(null);
  const semanas = Array.from({ length: celdas.length / 7 }, (_, i) => celdas.slice(i * 7, i * 7 + 7));

  const idEtiqueta = `${id}-etiqueta`;
  const idBoton = `${id}-boton`;
  const idPanel = `${id}-panel`;
  const idError = `${id}-error`;

  return (
    <div
      className="campo selector-periodo"
      ref={area}
      onKeyDown={(e) => {
        // Escape cierra solo el calendario: no debe cerrar tambien el dialogo que lo contiene.
        if (e.key !== 'Escape' || !abierto) return;
        e.preventDefault();
        e.stopPropagation();
        setAbierto(false);
        disparador.current?.focus();
      }}
    >
      <span className="campo__etiqueta" id={idEtiqueta}>
        {etiqueta}
      </span>
      <button
        type="button"
        id={idBoton}
        ref={disparador}
        className="campo__entrada selector-periodo__boton"
        aria-haspopup="dialog"
        aria-expanded={abierto}
        aria-controls={idPanel}
        aria-labelledby={`${idEtiqueta} ${idBoton}-valor`}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? idError : undefined}
        onClick={alternar}
      >
        <Icono nombre="calendario" />
        <span id={`${idBoton}-valor`} className={texto ? undefined : 'selector-periodo__vacio'}>
          {texto || textoVacio}
        </span>
      </button>
      {abierto ? (
        <div id={idPanel} className="selector-periodo__panel" role="dialog" aria-label={`Elegir ${etiqueta.toLocaleLowerCase('es')}`}>
          <div className="selector-periodo__mes">
            <button type="button" className="selector-periodo__nav" aria-label="Mes anterior" onClick={() => irAMes(-1)}>
              ‹
            </button>
            <strong aria-live="polite">{legible(MES, mes)}</strong>
            <button type="button" className="selector-periodo__nav" aria-label="Mes siguiente" onClick={() => irAMes(1)}>
              ›
            </button>
          </div>
          <table role="grid" className="selector-periodo__rejilla" aria-label={legible(MES, mes)} onKeyDown={teclado}>
            <thead>
              <tr>
                {SEMANA.map(([letra, nombre]) => (
                  <th key={nombre} scope="col" abbr={nombre}>
                    {letra}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {semanas.map((semana, i) => (
                <tr key={i}>
                  {semana.map((d, j) =>
                    d === null ? (
                      <td key={j} />
                    ) : (
                      <td key={d} role="gridcell">
                        <button
                          type="button"
                          data-dia={d}
                          tabIndex={d === foco ? 0 : -1}
                          aria-label={legible(LARGA, d)}
                          aria-pressed={unDia ? d === validoDesde : d === inicio || d === fin}
                          aria-disabled={habilitado(d) ? undefined : true}
                          aria-current={d === hoy ? 'date' : undefined}
                          className={[
                            'selector-periodo__dia',
                            (unDia ? d === validoDesde : d === inicio || d === fin) ? 'selector-periodo__dia--extremo' : '',
                            bajo && d > bajo && d < alto ? 'selector-periodo__dia--rango' : '',
                            d === hoy ? 'selector-periodo__dia--hoy' : '',
                          ]
                            .filter(Boolean)
                            .join(' ')}
                          onClick={() => elegir(d)}
                          onMouseEnter={() => eligiendoFin && habilitado(d) && setPrevia(d)}
                        >
                          {Number(d.slice(8))}
                        </button>
                      </td>
                    ),
                  )}
                </tr>
              ))}
            </tbody>
          </table>
          <p className="selector-periodo__estado" role="status">
            {unDia
              ? 'Elige la fecha.'
              : eligiendoFin
                ? `Inicio: ${legible(CORTA, inicio)}. Elige la fecha final (máximo ${maxDias} días).`
                : 'Elige la fecha de inicio y luego la final.'}
          </p>
          {!unDia && (validoDesde || validoHasta) ? (
            <button
              type="button"
              className="selector-periodo__limpiar"
              onClick={() => {
                onChange('', '');
                setAbierto(false);
                disparador.current?.focus();
              }}
            >
              Quitar periodo
            </button>
          ) : null}
        </div>
      ) : null}
      {error ? (
        <p className="campo__error" id={idError}>
          <Icono nombre="error" />
          <span>{error}</span>
        </p>
      ) : null}
    </div>
  );
}

/** Una sola fecha (`yyyy-mm-dd`, o vacio) con el mismo calendario del selector de periodo. */
export function SelectorFecha({ etiqueta, valor, onChange, error }: { etiqueta: string; valor: string; onChange: (valor: string) => void; error?: string }) {
  return <SelectorPeriodo modo="dia" etiqueta={etiqueta} desde={valor} hasta="" maxDias={1} onChange={(d) => onChange(d)} error={error} />;
}
