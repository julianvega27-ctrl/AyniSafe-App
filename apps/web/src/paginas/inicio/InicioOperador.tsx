import { lazy, Suspense, useEffect, useState } from 'react';
import { Link } from 'react-router';
import { api, type EntradaHistorialPanel, type LimitesDistritales, type MapaOperativo, type ResumenPanel } from '../../api/cliente';
import { Icono, type NombreIcono } from '../../componentes/iconos';
import { rutaSeccion } from '../../componentes/MarcoInstitucional';
import { TarjetaIndicador } from '../../componentes/TarjetaIndicador';
import { ACCIONES, ACTOR, ICONO_ACCION } from '../historial/acciones';
import { EstadoChip, IconoCategoria, Rotulo } from '../incidentes/FilaTarjeta';
import { LimiteMapa } from '../incidentes/MapaOperativo';
import { PRIORIDAD, fecha, textoHistorial } from '../incidentes/etiquetas';

const MapaLeaflet = lazy(() => import('../incidentes/MapaLeaflet'));

type Operador = Extract<ResumenPanel, { rol: 'operador' }>;

type Opcional<T> = { readonly estado: 'cargando' } | { readonly estado: 'listo'; readonly datos: T } | { readonly estado: 'fallo' };

const ACCIONES_RAPIDAS: readonly (readonly [string, string, string, NombreIcono])[] = [
  ['incidentes', 'Revisar la bandeja', 'Abre un caso para tomarlo o atenderlo.', 'portapapeles'],
  ['indicadores', 'Ver indicadores', 'Cifras de tu sede por periodo.', 'barras'],
  ['informes', 'Consultar informes', 'Informes mensuales de tu sede.', 'documento'],
];

/** Cuántas entradas de «Actividad reciente» se muestran; el resto está en Historial. */
const ACTIVIDAD_VISIBLE = 4;

/**
 * Inicio del operador como centro de operaciones (DESIGN.md «Inicio del operador en tarjetas», 08/12/2026).
 * Cifras de `GET /panel/resumen`; el mapa y la actividad reutilizan las consultas de Mapa e Historial,
 * dentro del mismo ámbito de la sede. Si una de ellas falla, el resto del inicio sigue disponible.
 */
export function InicioOperador({ datos: d }: { datos: Operador }) {
  const [mapa, setMapa] = useState<Opcional<MapaOperativo>>({ estado: 'cargando' });
  const [limites, setLimites] = useState<LimitesDistritales | null>(null);
  const [actividad, setActividad] = useState<Opcional<readonly EntradaHistorialPanel[]>>({ estado: 'cargando' });
  const [categorias, setCategorias] = useState<ReadonlyMap<string, string>>(new Map());

  useEffect(() => {
    const control = new AbortController();
    api
      .mapaOperativo({ periodo: '7d' }, control.signal)
      .then((r) => setMapa(r.tipo === 'ok' ? { estado: 'listo', datos: r.datos } : { estado: 'fallo' }))
      .catch(() => undefined);
    api
      .limites(control.signal)
      .then((r) => r.tipo === 'ok' && setLimites(r.datos))
      .catch(() => undefined);
    api
      .historialPanel({}, control.signal)
      .then((r) => setActividad(r.tipo === 'ok' ? { estado: 'listo', datos: r.datos.datos.slice(0, ACTIVIDAD_VISIBLE) } : { estado: 'fallo' }))
      .catch(() => undefined);
    api
      .categorias(control.signal)
      .then((r) => r.tipo === 'ok' && setCategorias(new Map(r.datos.categorias.map((c) => [c.id, c.nombre]))))
      .catch(() => undefined);
    return () => control.abort();
  }, []);

  // El resumen no trae distrito ni identificador de categoría: se toman del mapa cuando el caso aparece en él.
  const delMapa = new Map(mapa.estado === 'listo' ? mapa.datos.elementos.map((e) => [e.id, e]) : []);
  const idPorNombre = new Map([...categorias].map(([id, nombre]) => [nombre, id]));
  const cerrados = d.cerrados7d.ATENDIDO + d.cerrados7d.DESCARTADO;

  return (
    <div className="page-stack">
      <p className="inicio-periodo">
        <span className="estado-chip estado-chip--neutro">
          <Icono nombre="calendario" />
          Últimos 7 días
        </span>
        <small>Hora de Perú · Calculado: {fecha(d.calculadoEn)}</small>
      </p>
      <div className="kpi-grid" role="group" aria-label="Resumen de tu sede">
        <TarjetaIndicador compacta icono="documento" etiqueta="Sin tomar" valor={String(d.sinTomar)} nota="Casos abiertos sin responsable de tu institución" />
        <TarjetaIndicador compacta icono="usuario" etiqueta="Asignados a ti" valor={String(d.mios)} nota="Casos abiertos de los que eres responsable" />
        <TarjetaIndicador
          compacta
          icono="pulso"
          etiqueta="En atención"
          valor={String(d.porEstado.EN_ATENCION)}
          nota={`Registrados: ${d.porEstado.REGISTRADO} · En revisión: ${d.porEstado.EN_REVISION}`}
        />
        <TarjetaIndicador
          compacta
          icono="exito"
          etiqueta="Cerrados"
          valor={String(cerrados)}
          nota={`Atendidos: ${d.cerrados7d.ATENDIDO} · Descartados: ${d.cerrados7d.DESCARTADO} · últimos 7 días`}
        />
      </div>

      <div className="inicio-operador">
        <section className="panel" aria-labelledby="titulo-recientes">
          <div className="panel-heading">
            <div className="titulo-con-subtitulo">
              <h2 id="titulo-recientes" className="titulo-con-icono">
                <span className="titulo-con-icono__icono" aria-hidden="true">
                  <Icono nombre="capas" />
                </span>
                Bandeja de incidentes
              </h2>
              <p>Casos recientes en que participa tu sede.</p>
            </div>
            <Link className="text-link" to={rutaSeccion('operador', 'incidentes')}>
              Ver todos →
            </Link>
          </div>
          {d.recientes.length ? (
            <>
              <p className="fila-tarjeta__cuenta">{d.recientes.length === 1 ? '1 caso reciente' : `${d.recientes.length} casos recientes`}</p>
              <div className="tabla-tarjetas">
                <table>
                  <caption className="solo-lectores">Incidentes recientes de tu sede</caption>
                  <thead className="solo-lectores">
                    <tr>
                      <th scope="col">Incidente</th>
                      <th scope="col">Distrito</th>
                      <th scope="col">Prioridad</th>
                      <th scope="col">Estado</th>
                      <th scope="col">Registro</th>
                    </tr>
                  </thead>
                  <tbody>
                    {d.recientes.map((r) => {
                      const m = delMapa.get(r.id);
                      const nombre = r.categoria?.trim() || 'Categoría no disponible';
                      const p = PRIORIDAD[r.prioridad];
                      return (
                        <tr key={r.id} className="fila-tarjeta fila-tarjeta--enlace fila-tarjeta--inicio">
                          <td className="fila-tarjeta__incidente">
                            <IconoCategoria categoriaId={m?.categoria.id ?? idPorNombre.get(nombre) ?? ''} prioridad={r.prioridad} />
                            <Link className="incident-list-link fila-tarjeta__titulo" to={`${rutaSeccion('operador', 'incidentes')}/${r.id}`}>
                              <strong>{nombre}</strong>
                              <small>{r.referencia}</small>
                            </Link>
                          </td>
                          <td>
                            <Rotulo icono="ubicacion" texto="Distrito" />
                            <strong>{m?.distrito ? (m.distrito.nombre ?? m.distrito.id) : 'Sin dato'}</strong>
                          </td>
                          <td>
                            <Rotulo icono="aviso" texto="Prioridad" />
                            <span className={`priority-badge ${p.clase}`}>
                              <Icono nombre={p.icono} />
                              <span>{p.texto}</span>
                            </span>
                          </td>
                          <td>
                            <Rotulo icono="portapapeles" texto="Estado" />
                            <EstadoChip estado={r.estado} />
                          </td>
                          <td>
                            <Rotulo icono="calendario" texto="Registro" />
                            <strong>{fecha(r.registradoEn)}</strong>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </>
          ) : (
            <p className="empty">No hay incidentes recientes para tu sede.</p>
          )}
        </section>

        <div className="inicio-operador__lateral">
          <section className="panel inicio-mapa" aria-labelledby="titulo-inicio-mapa">
            <div className="panel-heading">
              <h2 id="titulo-inicio-mapa" className="titulo-con-icono">
                <span className="titulo-con-icono__icono" aria-hidden="true">
                  <Icono nombre="ubicacion" />
                </span>
                Incidentes en el mapa
              </h2>
              <Link className="text-link" to={rutaSeccion('operador', 'mapa')}>
                Ver mapa →
              </Link>
            </div>
            {mapa.estado === 'cargando' ? <p className="loading">Cargando mapa…</p> : null}
            {mapa.estado === 'fallo' ? <p className="empty">No se pudo cargar el mapa. Ábrelo desde «Ver mapa».</p> : null}
            {mapa.estado === 'listo' ? (
              <>
                <LimiteMapa alternativa={<p className="empty">No se pudo mostrar el mapa. Ábrelo desde «Ver mapa».</p>}>
                  <Suspense fallback={<p className="loading">Cargando mapa…</p>}>
                    <div className="map-frame">
                      <MapaLeaflet elementos={mapa.datos.elementos} limites={limites} distritoId="" onFalloTeselas={() => undefined} />
                    </div>
                  </Suspense>
                </LimiteMapa>
                <p className="inicio-mapa__nota">
                  {mapa.datos.elementos.length === 1 ? '1 incidente' : `${mapa.datos.elementos.length} incidentes`} en los últimos 7 días
                </p>
              </>
            ) : null}
          </section>

          <nav className="panel acciones-rapidas" aria-labelledby="titulo-acciones-rapidas">
            <h2 id="titulo-acciones-rapidas" className="titulo-con-icono">
              <span className="titulo-con-icono__icono" aria-hidden="true">
                <Icono nombre="enlace" />
              </span>
              Acciones rápidas
            </h2>
            <ul>
              {ACCIONES_RAPIDAS.map(([id, titulo, detalle, icono]) => (
                <li key={id}>
                  <Link to={rutaSeccion('operador', id)} className="acciones-rapidas__enlace">
                    <span className="acciones-rapidas__icono" aria-hidden="true">
                      <Icono nombre={icono} />
                    </span>
                    <span className="acciones-rapidas__texto">
                      <strong>{titulo}</strong>
                      <small>{detalle}</small>
                    </span>
                    <Icono nombre="siguiente" />
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        </div>
      </div>

      <section className="panel" aria-labelledby="titulo-actividad-reciente">
        <div className="panel-heading">
          <div className="titulo-con-subtitulo">
            <h2 id="titulo-actividad-reciente" className="titulo-con-icono">
              <span className="titulo-con-icono__icono" aria-hidden="true">
                <Icono nombre="reloj" />
              </span>
              Actividad reciente
            </h2>
            <p>Últimas acciones sobre los casos de tu sede.</p>
          </div>
          <Link className="text-link" to={rutaSeccion('operador', 'historial')}>
            Ver historial completo →
          </Link>
        </div>
        {actividad.estado === 'cargando' ? <p className="loading">Cargando actividad…</p> : null}
        {actividad.estado === 'fallo' ? <p className="empty">No se pudo cargar la actividad. Consúltala en Historial.</p> : null}
        {actividad.estado === 'listo' && actividad.datos.length === 0 ? <p className="empty">Sin acciones en los últimos 7 días.</p> : null}
        {actividad.estado === 'listo' && actividad.datos.length ? (
          <ol className="actividad-lista" aria-label="Actividad reciente">
            {actividad.datos.map((h) => (
              <li key={h.id} className="actividad-item actividad-item--fecha">
                <time className="actividad-item__hora" dateTime={h.instante}>
                  {fecha(h.instante)}
                </time>
                <span className={h.accion === 'prioridad' ? 'actividad-item__icono actividad-item__icono--aviso' : 'actividad-item__icono'} aria-hidden="true">
                  <Icono nombre={ICONO_ACCION[h.accion]} />
                </span>
                <div className="actividad-item__texto">
                  <strong>
                    {ACCIONES[h.accion]} · {h.referencia}
                  </strong>
                  <span>{textoHistorial(h, categorias)}</span>
                  {h.distrito ? <small>{h.distrito}</small> : null}
                </div>
                <span className="actividad-item__actor">
                  <Icono nombre="usuario" />
                  {h.actorNombre ?? ACTOR[h.actorTipo]}
                </span>
              </li>
            ))}
          </ol>
        ) : null}
      </section>
    </div>
  );
}
