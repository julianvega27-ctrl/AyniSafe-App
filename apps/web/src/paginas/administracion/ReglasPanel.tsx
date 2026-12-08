import { useEffect, useId, useState, type FormEvent } from 'react';
import { api, type ParametrosAlertas, type ParametrosDuplicados, type Rango, type ReglasEnrutamiento, type Resultado } from '../../api/cliente';
import { Boton } from '../../componentes/Boton';
import { CampoSeleccion } from '../../componentes/Campo';
import { Icono, type NombreIcono } from '../../componentes/iconos';
import { Mensaje } from '../../componentes/Mensaje';
import { useSesion } from '../../sesion/SesionContexto';
import { PRIORIDAD } from '../incidentes/etiquetas';
import { avisoDeError, AvisoAdminMensaje, DialogoMotivo, EstadoCarga, fechaHora, textoFallo, useCargaAdmin, type AvisoAdmin } from './comun';

/**
 * Reglas (consolidacion 11, RF24): la matriz de enrutamiento y la tabla de prioridad se consultan sin
 * editarse; el radio de cercania, la antiguedad para alertar y los parametros de duplicados se cambian con
 * motivo, dentro de los limites y con historial.
 */
export function ReglasPanel() {
  return (
    <div className="page-stack">
      <ParametrosAlertasBloque />
      <ParametrosDuplicadosBloque />
      <MatrizBloque />
    </div>
  );
}

const km = (m: number): string => `${(m / 1000).toLocaleString('es-PE')} km`;
const horas = (h: number): string => `${h} h`;
const minutos = (m: number): string => `${m} min`;

/** Valores ofrecidos dentro del rango: los candidatos que caben, los extremos y el vigente (aunque no sea un candidato). */
function opcionesDe(r: Rango, vigente: number, candidatos: readonly number[]): number[] {
  const dentro = candidatos.filter((n) => n >= r.min && n <= r.max);
  return [...new Set([r.min, ...dentro, r.max, vigente])].sort((a, b) => a - b);
}
const enteros = (r: Rango): number[] => Array.from({ length: r.max - r.min + 1 }, (_, i) => r.min + i);
const DISTANCIAS_M = [100, 200, 300, 400, 500, 600, 700, 800, 900, 1000, 1500, 2000, 2500, 3000, 4000, 5000, 6000, 7000, 8000, 9000, 10000];
const VENTANAS_MIN = [5, 10, 15, 20, 30, 45, 60, 90, 120, 180, 240, 300, 360, 480, 720, 1440];

const fueraDeRango = (valor: string, r: Rango, formato: (n: number) => string): string | null => {
  const n = Number(valor);
  return valor.trim() === '' || !Number.isInteger(n) || n < r.min || n > r.max ? `Elige un valor de ${formato(r.min)} a ${formato(r.max)}.` : null;
};

interface CampoNumerico {
  readonly clave: string;
  readonly etiqueta: string;
  /** Qué mide el parámetro (ayuda del campo); el rango va en la fila «Rangos válidos». */
  readonly descripcion: string;
  readonly rango: Rango;
  readonly vigente: number;
  /** Valores que se pueden elegir (en la unidad de la API) y como se muestran. */
  readonly opciones: readonly number[];
  readonly formato: (n: number) => string;
}

/** Formulario de dos parametros con limites; abre el dialogo de motivo solo si los valores son validos y cambian. */
function FormularioParametros({
  titulo,
  campos,
  onGuardar,
}: {
  titulo: string;
  campos: readonly CampoNumerico[];
  onGuardar: (valores: Record<string, number>, motivo: string) => Promise<Resultado<unknown>>;
}) {
  const { expirar } = useSesion();
  const [valores, setValores] = useState<Record<string, string>>(() => Object.fromEntries(campos.map((c) => [c.clave, String(c.vigente)])));
  const [errores, setErrores] = useState<Record<string, string>>({});
  const [confirmar, setConfirmar] = useState(false);
  const [aviso, setAviso] = useState<AvisoAdmin | null>(null);
  const firma = campos.map((c) => `${c.clave}:${c.vigente}`).join(',');
  // Tras guardar se recargan los vigentes: el formulario se sincroniza con lo confirmado por la API.
  useEffect(
    () => setValores(Object.fromEntries(campos.map((c) => [c.clave, String(c.vigente)]))),
    // `firma` resume los valores vigentes de `campos`, que es un arreglo nuevo en cada render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [firma],
  );

  function revisar(e: FormEvent) {
    e.preventDefault();
    const locales: Record<string, string> = {};
    for (const c of campos) {
      const error = fueraDeRango(valores[c.clave] ?? '', c.rango, c.formato);
      if (error) locales[c.clave] = error;
    }
    if (!Object.keys(locales).length && campos.every((c) => Number(valores[c.clave]) === c.vigente)) {
      locales[campos[0]!.clave] = 'Los valores son iguales a los vigentes.';
    }
    setErrores(locales);
    setAviso(null);
    if (!Object.keys(locales).length) setConfirmar(true);
  }

  async function guardar(motivo: string): Promise<string | null> {
    const numeros = Object.fromEntries(campos.map((c) => [c.clave, Number(valores[c.clave])]));
    const r = await onGuardar(numeros, motivo);
    if (r.tipo === 'ok') {
      setConfirmar(false);
      setAviso({
        tipo: 'exito',
        titulo: 'Parámetros actualizados',
        texto: 'Se aplican desde la próxima evaluación.',
      });
      return null;
    }
    if (r.tipo === 'error' && r.estado === 422 && r.campos && campos.some((c) => r.campos![c.clave])) {
      setConfirmar(false);
      setErrores({ ...r.campos });
      return null;
    }
    const a = avisoDeError(r, expirar);
    if (!a) setConfirmar(false);
    return textoFallo(a);
  }

  return (
    <>
      <AvisoAdminMensaje aviso={aviso} onCerrar={() => setAviso(null)} />
      <form className="parametros-form" onSubmit={revisar} aria-label={titulo} noValidate>
        {campos.map((c) => (
          <CampoSeleccion
            key={c.clave}
            etiqueta={c.etiqueta}
            ayuda={c.descripcion}
            value={valores[c.clave] ?? ''}
            onChange={(e) => setValores((v) => ({ ...v, [c.clave]: e.target.value }))}
            error={errores[c.clave]}
          >
            {c.opciones.map((n) => (
              <option key={n} value={n}>
                {c.formato(n)}
              </option>
            ))}
          </CampoSeleccion>
        ))}
        <div className="parametros-form__accion">
          <Boton type="submit">
            <Icono nombre="exito" />
            Cambiar
          </Boton>
        </div>
        <p className="parametros-form__rangos">
          <Icono nombre="info" />
          <span>
            <strong>Rangos válidos:</strong>{' '}
            {campos.map((c) => `${c.etiqueta.toLocaleLowerCase('es-PE')} de ${c.formato(c.rango.min)} a ${c.formato(c.rango.max)}`).join(' y ')}.
          </span>
        </p>
      </form>
      {confirmar ? (
        <DialogoMotivo
          titulo={`Cambiar ${titulo.toLowerCase()}`}
          descripcion={campos.map((c) => `${c.etiqueta}: ${c.formato(Number(valores[c.clave]))}`).join(' · ')}
          accion="Guardar cambio"
          onConfirmar={guardar}
          onCancelar={() => setConfirmar(false)}
        />
      ) : null}
    </>
  );
}

/**
 * Cabecera de un bloque de parametros (DESIGN.md «Reglas en tarjetas»): icono en recuadro, titulo con su
 * descripcion y, cuando ya cargaron, los valores vigentes en chips.
 */
function CabeceraParametros({
  id,
  icono,
  eyebrow,
  titulo,
  descripcion,
  vigentes,
}: {
  id: string;
  icono: NombreIcono;
  eyebrow: string;
  titulo: string;
  descripcion: string;
  vigentes: readonly { icono: NombreIcono; etiqueta: string; valor: string }[] | null;
}) {
  return (
    <div className="parametros-cabecera">
      <span className="parametros-cabecera__icono" aria-hidden="true">
        <Icono nombre={icono} />
      </span>
      <div className="parametros-cabecera__texto">
        <span className="eyebrow">{eyebrow}</span>
        <h2 id={id}>{titulo}</h2>
        <p className="campo__ayuda">{descripcion}</p>
      </div>
      {vigentes ? (
        <ul className="parametros-vigentes" aria-label={`Valores vigentes de ${titulo.toLocaleLowerCase('es-PE')}`}>
          {vigentes.map((v) => (
            <li key={v.etiqueta}>
              <Icono nombre={v.icono} />
              {v.etiqueta}: <strong>{v.valor}</strong>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

/** Historial como linea de tiempo; la version vigente se marca con un chip. */
function Historial({
  etiqueta,
  vigente,
  filas,
}: {
  etiqueta: string;
  vigente: string;
  filas: readonly {
    clave: string;
    texto: string;
    motivo: string;
    fecha: string;
    actor: string | null;
  }[];
}) {
  return (
    <div className="historial-parametros">
      <div className="historial-parametros__titulo">
        <Icono nombre="reloj" />
        <div>
          <h3>Historial de cambios</h3>
          <p className="campo__ayuda">Registro de las modificaciones de esta regla.</p>
        </div>
      </div>
      {filas.length === 0 ? (
        <p className="empty">Todavía no hay cambios registrados.</p>
      ) : (
        <ol className="historial-linea" aria-label={etiqueta}>
          {filas.map((f) => (
            <li key={f.clave} className={f.clave === vigente ? 'historial-linea__item historial-linea__item--vigente' : 'historial-linea__item'}>
              <span className="historial-linea__punto" aria-hidden="true" />
              <div className="historial-linea__contenido">
                <strong>{f.texto}</strong>
                <span>{f.motivo}</span>
                <small>
                  {fechaHora(f.fecha)} · {f.actor ?? 'Valor inicial'}
                </small>
              </div>
              {f.clave === vigente ? (
                <span className="estado-chip estado-chip--exito">
                  <Icono nombre="exito" />
                  Vigente
                </span>
              ) : null}
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

function ParametrosAlertasBloque() {
  const id = useId();
  const [carga, recargar] = useCargaAdmin((senal) => api.parametrosAlertas(senal));
  const d0 = carga.estado === 'listo' ? carga.datos.vigente : null;
  return (
    <section className="panel" aria-labelledby={id}>
      <CabeceraParametros
        id={id}
        icono="campana"
        eyebrow="Alertas preventivas"
        titulo="Radio y antigüedad para alertar"
        descripcion="Se avisa de los incidentes ocurridos dentro del radio de cercanía y hace menos de la antigüedad máxima."
        vigentes={
          d0
            ? [
                { icono: 'ubicacion', etiqueta: 'Radio actual', valor: km(d0.radioM) },
                { icono: 'reloj', etiqueta: 'Antigüedad actual', valor: horas(d0.antiguedadH) },
              ]
            : null
        }
      />
      <EstadoCarga carga={carga} recargar={recargar} texto="Cargando los parámetros de alertas…">
        {(d: ParametrosAlertas) => (
          <>
            <FormularioParametros
              titulo="Parámetros de alertas"
              campos={[
                {
                  clave: 'radioM',
                  etiqueta: 'Radio de cercanía',
                  descripcion: 'Distancia para considerar un incidente cercano.',
                  rango: d.limites.radioM,
                  vigente: d.vigente.radioM,
                  opciones: opcionesDe(d.limites.radioM, d.vigente.radioM, DISTANCIAS_M),
                  formato: km,
                },
                {
                  clave: 'antiguedadH',
                  etiqueta: 'Antigüedad máxima',
                  descripcion: 'Tiempo máximo desde que ocurrió el incidente.',
                  rango: d.limites.antiguedadH,
                  vigente: d.vigente.antiguedadH,
                  opciones: opcionesDe(d.limites.antiguedadH, d.vigente.antiguedadH, enteros(d.limites.antiguedadH)),
                  formato: horas,
                },
              ]}
              onGuardar={async (v, motivo) => {
                const r = await api.cambiarParametrosAlertas(v.radioM!, v.antiguedadH!, motivo);
                if (r.tipo === 'ok') recargar();
                return r;
              }}
            />
            <Historial
              etiqueta="Historial de los parámetros de alertas"
              vigente={d.vigente.version}
              filas={d.historial.map((h) => ({
                clave: h.version,
                texto: `${km(h.radioM)} · ${horas(h.antiguedadH)}`,
                motivo: h.motivo,
                fecha: h.vigenteDesde,
                actor: h.actorNombre,
              }))}
            />
          </>
        )}
      </EstadoCarga>
    </section>
  );
}

function ParametrosDuplicadosBloque() {
  const id = useId();
  const [carga, recargar] = useCargaAdmin((senal) => api.parametrosDuplicados(senal));
  const d0 = carga.estado === 'listo' ? carga.datos.vigente : null;
  return (
    <section className="panel" aria-labelledby={id}>
      <CabeceraParametros
        id={id}
        icono="capas"
        eyebrow="Análisis"
        titulo="Posibles duplicados"
        descripcion="Se sugieren incidentes de la misma categoría dentro de la distancia y la ventana máximas. «Misma categoría» no se cambia. La sugerencia solo propone: el operador confirma la vinculación."
        vigentes={
          d0
            ? [
                { icono: 'ubicacion', etiqueta: 'Distancia actual', valor: km(d0.distanciaM) },
                { icono: 'reloj', etiqueta: 'Ventana actual', valor: minutos(d0.ventanaMin) },
              ]
            : null
        }
      />
      <EstadoCarga carga={carga} recargar={recargar} texto="Cargando los parámetros de duplicados…">
        {(d: ParametrosDuplicados) => (
          <>
            <FormularioParametros
              titulo="Parámetros de duplicados"
              campos={[
                {
                  clave: 'distanciaM',
                  etiqueta: 'Distancia máxima',
                  descripcion: 'Distancia para considerar posibles duplicados.',
                  rango: d.limites.distanciaM,
                  vigente: d.vigente.distanciaM,
                  opciones: opcionesDe(d.limites.distanciaM, d.vigente.distanciaM, DISTANCIAS_M),
                  formato: km,
                },
                {
                  clave: 'ventanaMin',
                  etiqueta: 'Ventana máxima',
                  descripcion: 'Diferencia máxima de tiempo entre los incidentes.',
                  rango: d.limites.ventanaMin,
                  vigente: d.vigente.ventanaMin,
                  opciones: opcionesDe(d.limites.ventanaMin, d.vigente.ventanaMin, VENTANAS_MIN),
                  formato: minutos,
                },
              ]}
              onGuardar={async (v, motivo) => {
                const r = await api.cambiarParametrosDuplicados(v.distanciaM!, v.ventanaMin!, motivo);
                if (r.tipo === 'ok') recargar();
                return r;
              }}
            />
            <Historial
              etiqueta="Historial de los parámetros de duplicados"
              vigente={d.vigente.version}
              filas={d.historial.map((h) => ({
                clave: h.version,
                texto: `${km(h.distanciaM)} · ${minutos(h.ventanaMin)}`,
                motivo: h.motivo,
                fecha: h.vigenteDesde,
                actor: h.actorNombre,
              }))}
            />
          </>
        )}
      </EstadoCarga>
    </section>
  );
}

function MatrizBloque() {
  const id = useId();
  const [carga, recargar] = useCargaAdmin((senal) => api.reglasEnrutamiento(senal));
  return (
    <section className="panel" aria-labelledby={id}>
      <div className="panel-heading">
        <div>
          <span className="eyebrow">Solo consulta</span>
          <h2 id={id}>Destinatarios y prioridad por categoría</h2>
        </div>
      </div>
      <EstadoCarga carga={carga} recargar={recargar} texto="Cargando la matriz de enrutamiento…">
        {(d: ReglasEnrutamiento) => {
          const prioridad = new Map(d.prioridad.tabla.map((p) => [p.categoriaId, p.prioridad]));
          return (
            <>
              <Mensaje tipo="info">
                Matriz {d.matriz.version} y tabla {d.prioridad.version}. No se editan desde el panel. La prioridad es una propuesta inicial que el operador
                confirma o corrige; no es triaje clínico.
              </Mensaje>
              {/* Ajustes Sprint 2: rejilla de columnas iguales; nombre y prioridad en la cabecera de cada tarjeta. */}
              <ul className="cards cards--rejilla" aria-label="Reglas por categoría">
                {d.matriz.reglas.map((r) => {
                  const p = prioridad.get(r.categoriaId);
                  // Ajustes Sprint 2: todas las tarjetas con las mismas filas; la regla del accidente va en «También».
                  const adicionales = [
                    ...r.simultaneas.map((s) => s.nombre),
                    ...(r.accidente
                      ? ['SAMU como principal si hay heridos o atención médica (PNP pasa a simultánea)']
                      : r.samuSiHeridos
                        ? ['SAMU si hay heridos']
                        : []),
                  ];
                  return (
                    <li key={r.categoriaId} className="mini-card">
                      {/* La insignia va primero: misma posicion en todas las tarjetas, sin depender del largo del nombre. */}
                      <div className="mini-card__cabecera">
                        {p ? (
                          <ul className="estados" aria-label={`Prioridad propuesta para ${r.categoria}`}>
                            <li className={`priority-badge ${PRIORIDAD[p].clase}`}>
                              <Icono nombre={PRIORIDAD[p].icono} />
                              {PRIORIDAD[p].texto}
                            </li>
                          </ul>
                        ) : null}
                        <strong>{r.categoria}</strong>
                      </div>
                      <dl className="kv kv--tarjeta">
                        <dt>Principal</dt>
                        <dd>{r.principal.nombre}</dd>
                        <dt>También</dt>
                        <dd className={adicionales.length ? undefined : 'kv__vacio'}>{adicionales.length ? adicionales.join(', ') : 'Ninguna'}</dd>
                      </dl>
                    </li>
                  );
                })}
              </ul>
            </>
          );
        }}
      </EstadoCarga>
    </section>
  );
}
