import { useEffect, useState } from 'react';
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
import { Icono } from '../../componentes/iconos';
import { Mensaje } from '../../componentes/Mensaje';
import { rutaSeccion } from '../../componentes/MarcoInstitucional';
import { INSTITUCION, fecha, textoHistorial } from '../incidentes/etiquetas';
import { HistorialOrganizacion } from './HistorialOrganizacion';
import { ATAJOS, clasificar, horaDe, instante, periodoDeAtajo } from './periodo';

const ACCIONES: Record<AccionHistorial, string> = {
  asumir: 'Tomar o asignar caso',
  transicion: 'Cambio de estado',
  verificacion: 'Verificación',
  liberar: 'Liberar asignación',
  reasignar: 'Reasignar',
  vincular: 'Vincular duplicado',
  prioridad: 'Prioridad',
  publicar: 'Publicar',
  retirar: 'Retirar publicación',
  reservar: 'Reserva',
  categoria: 'Corrección de categoría',
};

const ACTOR: Record<EntradaHistorialPanel['actorTipo'], string> = {
  operador: 'Operador',
  administrador: 'Administración',
  sistema: 'Sistema',
};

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
  | { readonly estado: 'listo'; readonly datos: readonly EntradaHistorialPanel[]; readonly siguiente: string | null }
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
        if (r.tipo === 'ok') setCarga({ estado: 'listo', datos: r.datos.datos, siguiente: r.datos.siguiente });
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

  return (
    <div className="page-stack">
      <Mensaje tipo="info" titulo="Alcance del historial">
        {rol === 'operador'
          ? 'Muestra las acciones sobre incidentes en que participa tu sede.'
          : 'Muestra las acciones sobre incidentes del área piloto y, más abajo, los cambios de organización.'}
      </Mensaje>
      <section className="panel" aria-labelledby="titulo-filtros-historial">
        <div className="panel-heading">
          <h2 id="titulo-filtros-historial">Periodo y filtros</h2>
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
            <Boton variante="secundario" onClick={() => { setFiltros(VACIOS); setCursores([null]); }}>
              Limpiar
            </Boton>
            <Boton variante="secundario" onClick={() => { setCursores([null]); setIntento((n) => n + 1); }}>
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
          <h2 id="titulo-cambios">Cambios realizados</h2>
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
                  <details key={g.id} className="historial-grupo" open>
                    <summary>
                      {g.titulo} · {g.entradas.length} {g.entradas.length === 1 ? 'acción' : 'acciones'}
                    </summary>
                    <ol className="timeline">
                      {g.entradas.map((h) => (
                        <li key={h.id}>
                          <strong>
                            {ACCIONES[h.accion]} · {h.referencia}
                          </strong>
                          <span>{textoHistorial(h, categorias)}</span>
                          <span>
                            {h.actorNombre ?? ACTOR[h.actorTipo]} · {agrupar === 'dia' ? horaDe(h.instante) : fecha(h.instante)}
                          </span>
                          <small>{[INSTITUCION[h.institucion], h.distrito].filter(Boolean).join(' · ')}</small>
                          {h.motivo ? <small>Motivo: {h.motivo}</small> : null}
                          {h.incidenteId ? <Link to={`${rutaSeccion('operador', 'incidentes')}/${h.incidenteId}`}>Abrir caso</Link> : null}
                        </li>
                      ))}
                    </ol>
                  </details>
                ))}
              </div>
            ) : (
              <p className="empty">No hay acciones para estos filtros.</p>
            )}
            <div className="acciones-tarjeta paginacion">
              <Boton variante="enlace" disabled={cursores.length < 2} onClick={() => setCursores((c) => c.slice(0, -1))}>
                Anterior
              </Boton>
              <Boton variante="enlace" disabled={!carga.siguiente} onClick={() => carga.siguiente && setCursores((c) => [...c, carga.siguiente])}>
                Siguiente
              </Boton>
            </div>
          </>
        ) : null}
      </section>
      {rol === 'administrador' ? <HistorialOrganizacion onSesionVencida={onSesionVencida} /> : null}
    </div>
  );
}
