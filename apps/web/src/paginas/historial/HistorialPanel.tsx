import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import {
  api,
  type AccionHistorial,
  type DistritoCatalogo,
  type EntradaHistorialPanel,
  type Rol,
  type TipoInstitucion,
} from '../../api/cliente';
import { Boton } from '../../componentes/Boton';
import { CampoSeleccion } from '../../componentes/Campo';
import { SelectorPeriodo } from '../../componentes/SelectorPeriodo';
import { FalloDeConexion } from '../../componentes/FalloDeConexion';
import { Icono, type NombreIcono } from '../../componentes/iconos';
import { TarjetaIndicador } from '../../componentes/TarjetaIndicador';
import { Mensaje } from '../../componentes/Mensaje';
import { rutaSeccion } from '../../componentes/MarcoInstitucional';
import { INSTITUCION, fecha, textoHistorial } from '../incidentes/etiquetas';
import { HistorialOrganizacion } from './HistorialOrganizacion';
import { Paginacion } from './Paginacion';
import { ACCIONES, ACTOR, ICONO_ACCION } from './acciones';
import { ATAJOS, clasificar, horaDe, instante, periodoDeAtajo, periodoLegible } from './periodo';


interface Filtros {
  readonly desde: string;
  readonly hasta: string;
  readonly accion: AccionHistorial | '';
  readonly institucion: TipoInstitucion | '';
  readonly distritoId: string;
}
type Agrupar = 'dia' | 'distrito' | 'actor' | 'institucion' | 'accion';
const AGRUPAR: Record<Agrupar, string> = {
  dia: 'Día',
  distrito: 'Distrito',
  actor: 'Operador o actor',
  institucion: 'Institución',
  accion: 'Acción',
};
const VACIOS: Filtros = { desde: '', hasta: '', accion: '', institucion: '', distritoId: '' };

type Carga =
  | { readonly estado: 'cargando' }
  | {
      readonly estado: 'listo';
      readonly datos: readonly EntradaHistorialPanel[];
      readonly siguiente: string | null;
      readonly periodo: { readonly desde: string; readonly hasta: string };
    }
  | { readonly estado: 'fallo'; readonly causa: 'red' | 'servicio' }
  | { readonly estado: 'invalido' };

function claveDe(modo: Agrupar, h: EntradaHistorialPanel): string {
  switch (modo) {
    case 'distrito':
      return h.distrito ?? 'Sin distrito';
    case 'actor':
      return h.actorNombre ?? ACTOR[h.actorTipo];
    case 'institucion':
      return INSTITUCION[h.institucion];
    case 'accion':
      return ACCIONES[h.accion];
    default:
      return '';
  }
}

/**
 * Historial del panel (P8): composicion de History del origen con `GET /panel/historial`, acciones sobre
 * incidentes del ambito del rol. Consolidacion 12: el administrador ve ademas los cambios de organizacion.
 */
export function HistorialPanel({ rol, onSesionVencida }: { rol: Rol; onSesionVencida?: () => void }) {
  const [filtros, setFiltros] = useState<Filtros>(VACIOS);
  const [cursores, setCursores] = useState<readonly (string | null)[]>([null]);
  const [carga, setCarga] = useState<Carga>({ estado: 'cargando' });
  const [intento, setIntento] = useState(0);
  const [agrupar, setAgrupar] = useState<Agrupar>('dia');
  const [distritos, setDistritos] = useState<readonly DistritoCatalogo[]>([]);
  // Consolidacion 4: nombres de categorias para las correcciones (un fallo muestra identificadores).
  const [categorias, setCategorias] = useState<ReadonlyMap<string, string>>(new Map());
  const cursor = cursores[cursores.length - 1] ?? null;

  useEffect(() => {
    const control = new AbortController();
    api
      .distritos(control.signal)
      .then((r) => {
        if (r.tipo === 'ok') setDistritos(r.datos.distritos);
      })
      .catch(() => undefined);
    api
      .categorias(control.signal)
      .then((r) => {
        if (r.tipo === 'ok') setCategorias(new Map(r.datos.categorias.map((c) => [c.id, c.nombre])));
      })
      .catch(() => undefined);
    return () => control.abort();
  }, []);

  useEffect(() => {
    const control = new AbortController();
    setCarga({ estado: 'cargando' });
    api
      .historialPanel(
        {
          desde: instante(filtros.desde, false),
          hasta: instante(filtros.hasta, true),
          accion: filtros.accion,
          institucion: filtros.institucion,
          distritoId: filtros.distritoId,
          cursor,
        },
        control.signal,
      )
      .then((r) => {
        if (r.tipo === 'ok') setCarga({ estado: 'listo', datos: r.datos.datos, siguiente: r.datos.siguiente, periodo: r.datos.periodo });
        else if (r.tipo === 'error' && r.estado === 401) onSesionVencida?.();
        else if (r.tipo === 'error' && r.estado === 422) setCarga({ estado: 'invalido' });
        else setCarga({ estado: 'fallo', causa: r.tipo === 'red' ? 'red' : 'servicio' });
      })
      .catch(() => undefined);
    return () => control.abort();
  }, [filtros, cursor, intento, onSesionVencida]);

  const cambiar = <K extends keyof Filtros>(clave: K, valor: Filtros[K]) => {
    setFiltros((f) => ({ ...f, [clave]: valor }));
    setCursores([null]);
  };

  const aplicarAtajo = (dias: number) => {
    setFiltros((f) => ({ ...f, ...periodoDeAtajo(dias) }));
    setCursores([null]);
  };

  const activos = [
    filtros.desde || filtros.hasta ? `Periodo: ${filtros.desde || 'últimos 7 días'} a ${filtros.hasta || 'hoy'}` : null,
    filtros.accion ? `Acción: ${ACCIONES[filtros.accion]}` : null,
    filtros.institucion ? `Institución: ${INSTITUCION[filtros.institucion]}` : null,
    filtros.distritoId ? `Distrito: ${distritos.find((d) => d.id === filtros.distritoId)?.nombre ?? 'seleccionado'}` : null,
  ].filter((t): t is string => t !== null);

  const actividad = (
    <>
      {carga.estado === 'listo' ? <ResumenActividad carga={carga} /> : null}
      <section className="panel" aria-labelledby="titulo-filtros-historial">
        <div className="panel-heading">
          <h2 id="titulo-filtros-historial" className="titulo-con-icono">
            <span className="titulo-con-icono__icono" aria-hidden="true">
              <Icono nombre="filtro" />
            </span>
            Periodo y filtros
          </h2>
        </div>
        <div className="filtros-rejilla">
          <SelectorPeriodo
            etiqueta="Periodo"
            desde={filtros.desde}
            hasta={filtros.hasta}
            maxDias={31}
            onChange={(desde, hasta) => {
              setFiltros((f) => ({ ...f, desde, hasta }));
              setCursores([null]);
            }}
          />
          <CampoSeleccion etiqueta="Acción" value={filtros.accion} onChange={(e) => cambiar('accion', e.target.value as Filtros['accion'])}>
            <option value="">Todas</option>
            {Object.entries(ACCIONES).map(([v, t]) => (
              <option key={v} value={v}>
                {t}
              </option>
            ))}
          </CampoSeleccion>
          <CampoSeleccion etiqueta="Institución" value={filtros.institucion} onChange={(e) => cambiar('institucion', e.target.value as Filtros['institucion'])}>
            <option value="">Todas</option>
            {Object.entries(INSTITUCION).map(([v, t]) => (
              <option key={v} value={v}>
                {t}
              </option>
            ))}
          </CampoSeleccion>
          <CampoSeleccion etiqueta="Distrito" value={filtros.distritoId} onChange={(e) => cambiar('distritoId', e.target.value)}>
            <option value="">Todos</option>
            {distritos.map((d) => (
              <option key={d.id} value={d.id}>
                {d.nombre}
              </option>
            ))}
          </CampoSeleccion>
          <CampoSeleccion etiqueta="Agrupar por" value={agrupar} onChange={(e) => setAgrupar(e.target.value as Agrupar)}>
            {Object.entries(AGRUPAR).map(([v, t]) => (
              <option key={v} value={v}>
                {t}
              </option>
            ))}
          </CampoSeleccion>
        </div>
        <div className="filtros-pie">
          <div className="filtros-acciones" role="group" aria-label="Atajos de periodo">
            {ATAJOS.map((a) => (
              <Boton key={a.id} variante="secundario" onClick={() => aplicarAtajo(a.dias)}>
                {a.etiqueta}
              </Boton>
            ))}
          </div>
          <div className="filtros-acciones">
            <Boton
              variante="secundario"
              onClick={() => {
                setFiltros(VACIOS);
                setCursores([null]);
              }}
            >
              Limpiar
            </Boton>
            <Boton
              variante="secundario"
              onClick={() => {
                setCursores([null]);
                setIntento((n) => n + 1);
              }}
            >
              <Icono nombre="actualizar" />
              Actualizar
            </Boton>
          </div>
        </div>
        <p className="filtros-resumen" data-testid="filtros-activos">
          {activos.length ? `Filtros activos: ${activos.join(' · ')}` : 'Sin filtros activos. Se muestran los últimos 7 días (máximo 31, hora de Perú).'}
        </p>
      </section>
      <section className="panel" aria-labelledby="titulo-cambios">
        <div className="panel-heading">
          <h2 id="titulo-cambios" className="titulo-con-icono">
            <span className="titulo-con-icono__icono" aria-hidden="true">
              <Icono nombre="reloj" />
            </span>
            Cambios realizados
          </h2>
        </div>
        {carga.estado === 'cargando' ? (
          <p role="status" className="pendiente">
            <Icono nombre="reloj" />
            <span>Cargando historial…</span>
          </p>
        ) : null}
        {carga.estado === 'fallo' ? <FalloDeConexion tipo={carga.causa} onReintentar={() => setIntento((n) => n + 1)} /> : null}
        {carga.estado === 'invalido' ? (
          <Mensaje tipo="error" titulo="Revisa el periodo">
            El periodo no puede superar 31 días y «Desde» debe ser anterior a «Hasta».
          </Mensaje>
        ) : null}
        {carga.estado === 'listo' ? (
          <>
            {carga.datos.length ? (
              <div className="historial-desplazable" role="region" aria-label="Cambios realizados, desplazable" tabIndex={0}>
                {clasificar(carga.datos, agrupar === 'dia', (h) => claveDe(agrupar, h)).map((g) => (
                  <details key={g.id} className="historial-grupo actividad-grupo" open>
                    <summary>
                      <Icono nombre={agrupar === 'dia' ? 'calendario' : 'capas'} />
                      {g.titulo} · {g.entradas.length} {g.entradas.length === 1 ? 'acción' : 'acciones'}
                    </summary>
                    <ol className="actividad-lista">
                      {g.entradas.map((h) => (
                        <li key={h.id} className="actividad-item">
                          <time className="actividad-item__hora" dateTime={h.instante}>
                            {agrupar === 'dia' ? horaDe(h.instante) : fecha(h.instante)}
                          </time>
                          <span className={h.accion === 'prioridad' ? 'actividad-item__icono actividad-item__icono--aviso' : 'actividad-item__icono'} aria-hidden="true">
                            <Icono nombre={ICONO_ACCION[h.accion]} />
                          </span>
                          <div className="actividad-item__texto">
                            <strong>
                              {ACCIONES[h.accion]} · {h.referencia}
                            </strong>
                            <span>{textoHistorial(h, categorias)}</span>
                            <small>{[INSTITUCION[h.institucion], h.distrito].filter(Boolean).join(' · ')}</small>
                            {h.motivo ? <small>Motivo: {h.motivo}</small> : null}
                            {h.incidenteId ? <Link to={`${rutaSeccion('operador', 'incidentes')}/${h.incidenteId}`}>Abrir caso</Link> : null}
                          </div>
                          <span className="actividad-item__actor">
                            <Icono nombre="usuario" />
                            {h.actorNombre ?? ACTOR[h.actorTipo]}
                          </span>
                        </li>
                      ))}
                    </ol>
                  </details>
                ))}
              </div>
            ) : (
              <p className="empty">No hay acciones para estos filtros.</p>
            )}
            <Paginacion
              anterior={cursores.length > 1 ? () => setCursores((c) => c.slice(0, -1)) : null}
              siguiente={carga.siguiente ? () => carga.siguiente && setCursores((c) => [...c, carga.siguiente]) : null}
            />
          </>
        ) : null}
      </section>
    </>
  );

  return (
    <div className="page-stack">
      <Mensaje tipo="info" titulo="Alcance del historial">
        {rol === 'operador'
          ? 'Muestra las acciones sobre incidentes en que participa tu sede.'
          : 'Muestra las acciones sobre incidentes del área piloto y, en su pestaña, los cambios de organización.'}
      </Mensaje>
      {rol === 'administrador' ? <PestanasHistorial actividad={actividad} organizacion={<HistorialOrganizacion onSesionVencida={onSesionVencida} />} /> : actividad}
    </div>
  );
}

/**
 * Cifras de lo que se está mostrando (DESIGN.md «Historial en tarjetas»): se cuentan sobre la página cargada,
 * porque la API pagina por cursor y no entrega totales. El periodo es el que devolvió la API.
 */
function ResumenActividad({ carga }: { carga: Extract<Carga, { estado: 'listo' }> }) {
  const personas = new Set(carga.datos.map((h) => h.actorNombre ?? ACTOR[h.actorTipo])).size;
  const tipos = new Set(carga.datos.map((h) => h.accion)).size;
  return (
    <div className="kpi-grid" role="group" aria-label="Resumen de la actividad mostrada">
      <TarjetaIndicador
        compacta
        icono="portapapeles"
        etiqueta="Acciones mostradas"
        valor={carga.datos.length.toLocaleString('es-PE')}
        nota={carga.siguiente ? 'En esta página; hay más con «Siguiente»' : 'Todas las del periodo'}
      />
      <TarjetaIndicador compacta icono="usuarios" etiqueta="Personas involucradas" valor={personas.toLocaleString('es-PE')} nota="Entre las acciones mostradas" />
      <TarjetaIndicador compacta icono="capas" etiqueta="Tipos de acción" valor={tipos.toLocaleString('es-PE')} nota="Entre las acciones mostradas" />
      <TarjetaIndicador compacta icono="calendario" etiqueta="Periodo consultado" valor={periodoLegible(carga.periodo.desde, carga.periodo.hasta)} nota="Hora de Perú" />
    </div>
  );
}

type Pestana = 'actividad' | 'organizacion';
const PESTANAS: readonly (readonly [Pestana, string, NombreIcono])[] = [
  ['actividad', 'Actividad de incidentes', 'reloj'],
  ['organizacion', 'Cambios de organización', 'capas'],
];

/** Pestañas del administrador: una sola vista a la vez; flechas, Inicio y Fin mueven entre pestañas. */
function PestanasHistorial({ actividad, organizacion }: { actividad: React.ReactNode; organizacion: React.ReactNode }) {
  const [activa, setActiva] = useState<Pestana>('actividad');
  const botones = useRef<Record<Pestana, HTMLButtonElement | null>>({ actividad: null, organizacion: null });
  function teclado(e: React.KeyboardEvent, actual: number) {
    const total = PESTANAS.length;
    const destino =
      e.key === 'ArrowRight' ? (actual + 1) % total : e.key === 'ArrowLeft' ? (actual - 1 + total) % total : e.key === 'Home' ? 0 : e.key === 'End' ? total - 1 : null;
    if (destino === null) return;
    e.preventDefault();
    const id = PESTANAS[destino]![0];
    setActiva(id);
    botones.current[id]?.focus();
  }
  return (
    <>
      <div className="pestanas" role="tablist" aria-label="Vistas del historial">
        {PESTANAS.map(([id, texto, icono], i) => (
          <button
            key={id}
            ref={(b) => {
              botones.current[id] = b;
            }}
            type="button"
            role="tab"
            id={`pestana-${id}`}
            aria-selected={activa === id}
            aria-controls={`panel-${id}`}
            tabIndex={activa === id ? 0 : -1}
            className="pestanas__boton"
            onClick={() => setActiva(id)}
            onKeyDown={(e) => teclado(e, i)}
          >
            <Icono nombre={icono} />
            {texto}
          </button>
        ))}
      </div>
      {/* Los dos paneles quedan montados para conservar periodo, filtros y página al alternar. */}
      {PESTANAS.map(([id]) => (
        <div key={id} role="tabpanel" id={`panel-${id}`} aria-labelledby={`pestana-${id}`} className="page-stack" hidden={activa !== id}>
          {id === 'actividad' ? actividad : organizacion}
        </div>
      ))}
    </>
  );
}
