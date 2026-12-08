import { useCallback, useEffect, useLayoutEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import { api, type FilaBandeja, type FiltroResponsable, type ResumenIncidente } from '../../api/cliente';
import { Boton, BotonEnlace } from '../../componentes/Boton';
import { FalloDeConexion } from '../../componentes/FalloDeConexion';
import { Icono } from '../../componentes/iconos';
import { Mensaje } from '../../componentes/Mensaje';
import { useSesion } from '../../sesion/SesionContexto';
import { BloqueAtencion, HistorialOperativo } from './Atencion';
import { UbicacionYPublicacion } from './Publicacion';
import { BloqueCondicionMedica, SeccionEvaluacionSamu } from './Evaluacion';
import { BloquePosiblesDuplicados } from './PosiblesDuplicados';
import { Fotografias } from './Fotografias';
import { FilaTelefonoInformante } from './FilaTelefonoInformante';
import { fecha, INSTITUCION, PAPEL, PRIORIDAD, textoTerritorio } from './etiquetas';
import { EstadoChip, IconoCategoria, Rotulo } from './FilaTarjeta';

/**
 * Bandeja del operador (P4.2). Reproduce la tabla de Incidents.jsx del origen (efc1bce8) sin el
 * formulario telefonico ni los filtros de estado. Conserva el orden de la API (FIFO) y no consulta
 * periodicamente: «Actualizar» vuelve a pedir la primera pagina. Los avisos llegan en P8.
 */

export const RUTA_BANDEJA = '/panel/operador/incidentes';

type Estado =
  | { readonly estado: 'cargando' }
  | { readonly estado: 'listo'; readonly elementos: readonly FilaBandeja[]; readonly siguiente: string | null }
  | { readonly estado: 'sin-permiso' }
  | { readonly estado: 'fallo'; readonly causa: 'red' | 'servicio' };

/**
 * Ultima bandeja vista, solo en memoria y por usuario, para volver del resumen a la misma posicion.
 * No se guarda en el navegador y se descarta al pulsar «Actualizar».
 */
/** Consolidacion 10: descarte vencido cuyo contenido elimino la conservacion. */
const CONTENIDO_ELIMINADO = 'Contenido eliminado por plazo de conservación';
const memoria = new Map<string, { elementos: readonly FilaBandeja[]; siguiente: string | null; desplazamiento: number }>();

export function olvidarBandeja(): void {
  memoria.clear();
}

/** Filtros por responsable (P6 grupo D): la API filtra y conserva el orden de llegada. */
const FILTROS: readonly (readonly [FiltroResponsable, string])[] = [
  ['sin_tomar', 'Sin tomar'],
  ['mios', 'Mis casos'],
  ['todos', 'Todos'],
];
const VACIO: Record<FiltroResponsable, string> = {
  sin_tomar: 'No hay casos abiertos de tu sede sin responsable.',
  mios: 'No tienes casos asignados.',
  todos: 'No hay incidentes asignados a tu sede.',
};

function Etiquetas({ fila }: { fila: FilaBandeja }) {
  return (
    <ul className="incident-indicators" aria-label="Indicadores">
      <li className={`priority-badge ${PRIORIDAD[fila.prioridad].clase}`}>
        <Icono nombre={PRIORIDAD[fila.prioridad].icono} />
        <span>
          Prioridad: {PRIORIDAD[fila.prioridad].texto}
          {fila.prioridadOrigen === 'propuesta' ? ' (propuesta)' : fila.prioridadOrigen === 'revisada' ? ' (revisada)' : ''}
        </span>
      </li>
      {fila.responsable?.asignado ? (
        <li className="pill">
          <Icono nombre="info" />
          <span>{fila.responsable.esUsted ? 'Asumido por ti' : 'Con responsable'}</span>
        </li>
      ) : fila.estado !== 'CERRADO' ? (
        <li className="pill warn">
          <Icono nombre="aviso" />
          <span>Sin responsable en tu institución</span>
        </li>
      ) : null}
      {fila.vinculado ? (
        <li className="pill">
          <Icono nombre="info" />
          <span>Duplicado vinculado</span>
        </li>
      ) : null}
      {fila.restituidoHasta ? (
        <li className="pill">
          <Icono nombre="info" />
          <span>Restituido hasta {fecha(fila.restituidoHasta)}</span>
        </li>
      ) : null}
      {fila.condicionMedicaPorConfirmar ? (
        <li className="pill warn">
          <Icono nombre="aviso" />
          <span>Condición médica por confirmar</span>
        </li>
      ) : null}
    </ul>
  );
}

export function Bandeja() {
  const { sesion, expirar } = useSesion();
  // Consolidacion 4: aviso al volver de un caso que la sede dejo de ver por una correccion de categoria.
  const avisoNavegacion = (useLocation().state as { aviso?: unknown } | null)?.aviso;
  const aviso = typeof avisoNavegacion === 'string' ? avisoNavegacion : null;
  const [filtro, setFiltro] = useState<FiltroResponsable>('todos');
  const usuarioId = sesion.estado === 'autenticado' ? sesion.usuario.id : '';
  const clave = `${usuarioId}:${filtro}`;
  const recordado = memoria.get(clave);
  const [datos, setDatos] = useState<Estado>(
    recordado ? { estado: 'listo', elementos: recordado.elementos, siguiente: recordado.siguiente } : { estado: 'cargando' },
  );
  const [version, setVersion] = useState(recordado ? -1 : 0);
  const [cargandoMas, setCargandoMas] = useState(false);
  const [falloMas, setFalloMas] = useState(false);

  useLayoutEffect(() => {
    if (recordado && recordado.desplazamiento > 0) window.scrollTo(0, recordado.desplazamiento);
    // Solo al montar: restaura la posicion de la visita anterior.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (version < 0) return;
    const control = new AbortController();
    api
      .bandeja(null, control.signal, filtro)
      .then((r) => {
        if (r.tipo === 'ok') setDatos({ estado: 'listo', elementos: r.datos.elementos, siguiente: r.datos.siguiente });
        else if (r.tipo === 'error' && r.estado === 401) expirar();
        else if (r.tipo === 'error' && r.estado === 403) setDatos({ estado: 'sin-permiso' });
        else setDatos({ estado: 'fallo', causa: r.tipo === 'red' ? 'red' : 'servicio' });
      })
      .catch(() => {
        /* cancelada al salir */
      });
    return () => control.abort();
    // filtro forma parte de la consulta: cambiarlo vuelve a pedir la primera pagina.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [version, expirar]);

  useEffect(() => {
    if (datos.estado === 'listo' && usuarioId) {
      memoria.set(clave, { elementos: datos.elementos, siguiente: datos.siguiente, desplazamiento: memoria.get(clave)?.desplazamiento ?? 0 });
    }
  }, [datos, usuarioId, clave]);

  const actualizar = useCallback(() => {
    memoria.delete(clave);
    setFalloMas(false);
    setDatos({ estado: 'cargando' });
    setVersion((v) => (v < 0 ? 1 : v + 1));
  }, [clave]);

  const elegirFiltro = (f: FiltroResponsable) => {
    if (f === filtro) return;
    memoria.delete(`${usuarioId}:${f}`);
    setFiltro(f);
    setFalloMas(false);
    setDatos({ estado: 'cargando' });
    setVersion((v) => (v < 0 ? 1 : v + 1));
  };

  async function cargarMas() {
    if (datos.estado !== 'listo' || !datos.siguiente || cargandoMas) return;
    setCargandoMas(true);
    setFalloMas(false);
    const r = await api.bandeja(datos.siguiente, undefined, filtro);
    setCargandoMas(false);
    if (r.tipo === 'ok') {
      setDatos({ estado: 'listo', elementos: [...datos.elementos, ...r.datos.elementos], siguiente: r.datos.siguiente });
    } else if (r.tipo === 'error' && r.estado === 401) expirar();
    else setFalloMas(true);
  }

  const recordarPosicion = () => {
    const actual = memoria.get(clave);
    if (actual) memoria.set(clave, { ...actual, desplazamiento: window.scrollY });
  };

  return (
    <section className="panel" aria-labelledby="titulo-bandeja">
      <div className="panel-heading">
        <div>
          <span className="eyebrow">Bandeja</span>
          <h2 id="titulo-bandeja">Incidentes de tu sede</h2>
        </div>
        <Boton variante="secundario" onClick={actualizar} cargando={datos.estado === 'cargando'}>
          Actualizar
        </Boton>
      </div>
      <p>En orden de llegada, del más antiguo al más reciente. La lista no se actualiza sola: usa «Actualizar».</p>
      {aviso ? (
        <div role="status">
          <Mensaje tipo="exito" titulo={aviso}>
            El caso queda en el historial de tu sede, pero ya no aparece en la bandeja.
          </Mensaje>
        </div>
      ) : null}
      <div className="segmented" role="group" aria-label="Filtrar por responsable">
        {FILTROS.map(([valor, texto]) => (
          <button key={valor} type="button" aria-pressed={filtro === valor} onClick={() => elegirFiltro(valor)}>
            {texto}
          </button>
        ))}
      </div>

      {datos.estado === 'cargando' ? (
        <p role="status" className="pendiente">
          <Icono nombre="reloj" />
          <span>Cargando la bandeja…</span>
        </p>
      ) : null}
      {datos.estado === 'fallo' ? <FalloDeConexion tipo={datos.causa} onReintentar={actualizar} /> : null}
      {datos.estado === 'sin-permiso' ? (
        <Mensaje tipo="error" titulo="No puedes consultar la bandeja">
          Tu cuenta no tiene permiso o tu sede no está habilitada para atención.
        </Mensaje>
      ) : null}

      {datos.estado === 'listo' && datos.elementos.length === 0 ? (
        <p className="empty">{VACIO[filtro]}</p>
      ) : null}

      {datos.estado === 'listo' && datos.elementos.length > 0 ? (
        <>
          <p className="fila-tarjeta__cuenta">
            {datos.siguiente
              ? `${datos.elementos.length} incidentes cargados · hay más con «Cargar más»`
              : `${datos.elementos.length} ${datos.elementos.length === 1 ? 'incidente' : 'incidentes'}`}
          </p>
          <div className="tabla-tarjetas">
            <table>
              <caption className="solo-lectores">Incidentes de tu sede en orden de llegada</caption>
              <thead className="solo-lectores">
                <tr>
                  <th scope="col">Incidente</th>
                  <th scope="col">Distrito</th>
                  <th scope="col">Tu institución</th>
                  <th scope="col">Estado</th>
                  <th scope="col">Registro</th>
                </tr>
              </thead>
              <tbody>
                {datos.elementos.map((f) => (
                  <tr key={f.id} className="fila-tarjeta fila-tarjeta--enlace">
                    <td className="fila-tarjeta__incidente">
                      <IconoCategoria categoriaId={f.categoria.id} prioridad={f.prioridad} />
                      <Link className="incident-list-link fila-tarjeta__titulo" to={`${RUTA_BANDEJA}/${f.id}`} onClick={recordarPosicion}>
                        <strong>{f.categoria.nombre ?? 'Categoría no disponible'}</strong>
                        <small>{f.referencia}</small>
                      </Link>
                      <Etiquetas fila={f} />
                    </td>
                    <td>
                      <Rotulo icono="ubicacion" texto="Distrito" />
                      <strong>{f.distrito ? (f.distrito.nombre ?? f.distrito.id) : 'Sin distrito resuelto'}</strong>
                    </td>
                    <td>
                      <Rotulo icono="edificio" texto="Tu institución" />
                      <strong>{PAPEL[f.papel]}</strong>
                    </td>
                    <td>
                      <Rotulo icono="portapapeles" texto="Estado" />
                      <EstadoChip estado={f.estado} />
                    </td>
                    <td>
                      <Rotulo icono="calendario" texto="Registro" />
                      <strong>{fecha(f.registradoEn)}</strong>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {falloMas ? (
            <Mensaje tipo="error" titulo="No pudimos cargar más incidentes">
              Revisa tu conexión e inténtalo de nuevo.
            </Mensaje>
          ) : null}
          {datos.siguiente ? (
            <div className="cargar-mas">
              <Boton variante="secundario" onClick={() => void cargarMas()} cargando={cargandoMas}>
                Cargar más
              </Boton>
            </div>
          ) : null}
        </>
      ) : null}
    </section>
  );
}

type EstadoResumen =
  | { readonly estado: 'cargando' }
  | { readonly estado: 'listo'; readonly resumen: ResumenIncidente }
  | { readonly estado: 'no-disponible' }
  | { readonly estado: 'archivado' }
  | { readonly estado: 'sin-permiso' }
  | { readonly estado: 'fallo'; readonly causa: 'red' | 'servicio' };

/** panel-admin-reportes-periodo: el caso cerrado ya consta en el informe mensual de la sede. */
export const RUTA_INFORMES_OPERADOR = '/panel/operador/informes';

/**
 * Resumen limitado de un incidente de la bandeja. Ofrece solo las acciones que la API tiene: precisar
 * la condicion medica y, para SAMU participante, la evaluacion rapida (P5.1), y muestra las fotografias
 * del reporte (P5.2) y la atencion institucional (P6) con las acciones que la API permite.
 */
export function ResumenIncidenteVista({ id }: { id: string }) {
  const { expirar } = useSesion();
  const navegar = useNavigate();
  const [datos, setDatos] = useState<EstadoResumen>({ estado: 'cargando' });
  const [intento, setIntento] = useState(0);
  const [aviso, setAviso] = useState<string | null>(null);
  const actualizado = (texto: string) => {
    setAviso(texto);
    setIntento((n) => n + 1);
  };

  useEffect(() => {
    const control = new AbortController();
    api
      .resumenIncidente(id, control.signal)
      .then((r) => {
        if (r.tipo === 'ok') setDatos({ estado: 'listo', resumen: r.datos });
        else if (r.tipo === 'error' && r.estado === 401) expirar();
        else if (r.tipo === 'error' && r.codigo === 'INCIDENTE_ARCHIVADO') setDatos({ estado: 'archivado' });
        else if (r.tipo === 'error' && r.estado === 404) setDatos({ estado: 'no-disponible' });
        else if (r.tipo === 'error' && r.estado === 403) setDatos({ estado: 'sin-permiso' });
        else setDatos({ estado: 'fallo', causa: r.tipo === 'red' ? 'red' : 'servicio' });
      })
      .catch(() => {
        /* cancelada al salir */
      });
    return () => control.abort();
  }, [id, intento, expirar]);

  const volver = (
    <BotonEnlace variante="secundario" to={RUTA_BANDEJA}>
      Volver a la bandeja
    </BotonEnlace>
  );

  if (datos.estado === 'cargando') {
    return (
      <p role="status" className="pendiente">
        <Icono nombre="reloj" />
        <span>Cargando el incidente…</span>
      </p>
    );
  }
  if (datos.estado === 'fallo') {
    return (
      <>
        <FalloDeConexion
          tipo={datos.causa}
          onReintentar={() => {
            setDatos({ estado: 'cargando' });
            setIntento((n) => n + 1);
          }}
        />
        {volver}
      </>
    );
  }
  if (datos.estado === 'archivado') {
    // Sin datos del caso: solo la explicacion y el camino a los informes de la sede.
    return (
      <>
        <Mensaje
          tipo="info"
          titulo="Este incidente está en el informe mensual"
          accion={<BotonEnlace to={RUTA_INFORMES_OPERADOR}>Ver los informes de tu sede</BotonEnlace>}
        >
          Se cerró en un mes anterior y ya se documentó en el informe mensual de tu sede, así que salió del panel.
          Descarga el informe del mes en que se cerró para consultarlo.
        </Mensaje>
        {volver}
      </>
    );
  }
  if (datos.estado === 'no-disponible' || datos.estado === 'sin-permiso') {
    return (
      <>
        <Mensaje tipo="error" titulo={datos.estado === 'no-disponible' ? 'Incidente no disponible' : 'No puedes consultar este incidente'}>
          {datos.estado === 'no-disponible'
            ? 'No existe o no corresponde a tu sede.'
            : 'Tu cuenta no tiene permiso o tu sede no está habilitada para atención.'}
        </Mensaje>
        {volver}
      </>
    );
  }

  const r = datos.resumen;
  return (
    <div className="page-stack">
      <div>{volver}</div>
      {aviso ? (
        <div role="status">
          <Mensaje tipo="exito" titulo={aviso}>
            El resumen se actualizó con los datos vigentes.
          </Mensaje>
        </div>
      ) : null}
      {/* Ajustes Sprint 2 (DESIGN.md): arriba el incidente, sus evidencias y el resumen de heridos; en medio la
          atención a todo el ancho; abajo el mapa con la publicación y, a su lado, análisis e historial. El
          estado se muestra una sola vez, en el recorrido de la atención. */}
      <div className="detalle-incidente">
        <div className="detalle-superior">
        <section className="panel" aria-labelledby="titulo-resumen">
          <div className="panel-heading">
            <div>
              <span className="eyebrow">{r.referencia}</span>
              <h2 id="titulo-resumen">{r.categoria.nombre ?? 'Categoría no disponible'}</h2>
            </div>
          </div>
          <Etiquetas fila={r} />
          <dl className="kv">
            <dt>Tu institución</dt>
            <dd>{PAPEL[r.papel]}</dd>
            <dt>Distrito</dt>
            <dd>{textoTerritorio(r.territorio)}</dd>
            <dt>Ocurrió</dt>
            <dd>
              {r.ocurrencia.modo === 'ahora' ? 'En el momento del reporte' : 'Antes del reporte'} · {fecha(r.ocurrencia.instante)}
            </dd>
            <dt>Registro</dt>
            <dd>{fecha(r.registradoEn)}</dd>
            <FilaTelefonoInformante key={r.id} resumen={r} />
            <dt>Otras instituciones</dt>
            <dd>{r.otrasInstituciones.length ? r.otrasInstituciones.map((i) => INSTITUCION[i] ?? i).join(', ') : 'Ninguna'}</dd>
          </dl>
          <p className="description">{r.contenidoEliminado || r.descripcion === null ? CONTENIDO_ELIMINADO : r.descripcion}</p>
        </section>
        <Fotografias incidenteId={r.id} evidencias={r.evidencias ?? []} />
        <BloqueCondicionMedica resumen={r} onActualizado={actualizado} />
        </div>
        <BloqueAtencion
          resumen={r}
          onActualizado={actualizado}
          onSinAcceso={(texto) => {
            // Consolidacion 4: la sede perdio la competencia; la bandeja se vuelve a pedir y explica el motivo.
            olvidarBandeja();
            navegar(RUTA_BANDEJA, { state: { aviso: texto } });
          }}
        />
        <div className="detalle-inferior">
          <UbicacionYPublicacion resumen={r} onActualizado={actualizado} />
          <div className="detail-columna">
            <BloquePosiblesDuplicados resumen={r} version={intento} onActualizado={actualizado} />
            <HistorialOperativo resumen={r} />
            {r.accesoSanitario ? <SeccionEvaluacionSamu resumen={r} version={intento} onActualizado={actualizado} /> : null}
          </div>
        </div>
      </div>
    </div>
  );
}
