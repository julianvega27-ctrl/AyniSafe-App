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
import { Campo, CampoSeleccion } from '../../componentes/Campo';
import { FalloDeConexion } from '../../componentes/FalloDeConexion';
import { Icono } from '../../componentes/iconos';
import { Mensaje } from '../../componentes/Mensaje';
import { rutaSeccion } from '../../componentes/MarcoInstitucional';
import { INSTITUCION, fecha, textoHistorial } from '../incidentes/etiquetas';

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
const VACIOS: Filtros = { desde: '', hasta: '', accion: '', institucion: '', distritoId: '' };

/** Fecha local (yyyy-mm-dd, hora de Peru) a instante ISO: inicio del dia, o inicio del dia siguiente para «hasta». */
function instante(diaLocal: string, finDelDia: boolean): string | undefined {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(diaLocal)) return undefined;
  const t = new Date(`${diaLocal}T00:00:00-05:00`);
  if (finDelDia) t.setUTCDate(t.getUTCDate() + 1);
  return t.toISOString();
}

type Carga =
  | { readonly estado: 'cargando' }
  | { readonly estado: 'listo'; readonly datos: readonly EntradaHistorialPanel[]; readonly siguiente: string | null }
  | { readonly estado: 'fallo'; readonly causa: 'red' | 'servicio' }
  | { readonly estado: 'invalido' };

/**
 * Historial del panel (P8): composicion de History del origen con `GET /panel/historial`. Solo acciones
 * sobre incidentes del ambito del rol; la auditoria de organizacion esta pendiente y se declara.
 */
export function HistorialPanel({ rol, onSesionVencida }: { rol: Rol; onSesionVencida?: () => void }) {
  const [filtros, setFiltros] = useState<Filtros>(VACIOS);
  const [cursores, setCursores] = useState<readonly (string | null)[]>([null]);
  const [carga, setCarga] = useState<Carga>({ estado: 'cargando' });
  const [intento, setIntento] = useState(0);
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

  return (
    <div className="page-stack">
      <Mensaje tipo="info" titulo="Alcance del historial">
        Muestra las acciones sobre incidentes {rol === 'operador' ? 'en que participa tu sede' : 'del área piloto'}. La auditoría de cambios de
        sedes, coberturas y cuentas está pendiente.
      </Mensaje>
      <section className="panel" aria-labelledby="titulo-filtros-historial">
        <div className="panel-heading">
          <h2 id="titulo-filtros-historial">Periodo y filtros</h2>
        </div>
        <div className="map-filters">
          <Campo etiqueta="Desde" type="date" value={filtros.desde} onChange={(e) => cambiar('desde', e.target.value)} />
          <Campo etiqueta="Hasta" type="date" value={filtros.hasta} onChange={(e) => cambiar('hasta', e.target.value)} />
          <CampoSeleccion etiqueta="Acción" value={filtros.accion} onChange={(e) => cambiar('accion', e.target.value as Filtros['accion'])}>
            <option value="">Todas las acciones</option>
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
        </div>
        <p className="map-note">Sin fechas se muestran los últimos 7 días; el periodo máximo es de 31 días. Hora de Perú.</p>
        <div className="acciones-tarjeta">
          <Boton variante="secundario" onClick={() => { setFiltros(VACIOS); setCursores([null]); }}>
            Limpiar filtros
          </Boton>
          <Boton variante="secundario" onClick={() => { setCursores([null]); setIntento((n) => n + 1); }}>
            Actualizar historial
          </Boton>
        </div>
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
              <ol className="timeline">
                {carga.datos.map((h) => (
                  <li key={h.id}>
                    <strong>
                      {ACCIONES[h.accion]} · {h.referencia}
                    </strong>
                    <span>{textoHistorial(h, categorias)}</span>
                    <span>
                      {h.actorNombre ?? ACTOR[h.actorTipo]} · {fecha(h.instante)}
                    </span>
                    <small>{[INSTITUCION[h.institucion], h.distrito].filter(Boolean).join(' · ')}</small>
                    {h.motivo ? <small>Motivo: {h.motivo}</small> : null}
                    {h.incidenteId ? <Link to={`${rutaSeccion('operador', 'incidentes')}/${h.incidenteId}`}>Abrir caso</Link> : null}
                  </li>
                ))}
              </ol>
            ) : (
              <p className="empty">No hay acciones para estos filtros.</p>
            )}
            <div className="acciones-tarjeta">
              <Boton variante="secundario" disabled={cursores.length < 2} onClick={() => setCursores((c) => c.slice(0, -1))}>
                Anterior
              </Boton>
              <span>
                Página {cursores.length} · {carga.datos.length} acciones
              </span>
              <Boton variante="secundario" disabled={!carga.siguiente} onClick={() => carga.siguiente && setCursores((c) => [...c, carga.siguiente])}>
                Siguiente
              </Boton>
            </div>
          </>
        ) : null}
      </section>
    </div>
  );
}
