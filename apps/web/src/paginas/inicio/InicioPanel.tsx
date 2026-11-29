import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { api, type ResumenPanel } from '../../api/cliente';
import { Boton } from '../../componentes/Boton';
import { FalloDeConexion } from '../../componentes/FalloDeConexion';
import { Icono } from '../../componentes/iconos';
import { rutaSeccion } from '../../componentes/MarcoInstitucional';
import { ESTADO, PRIORIDAD, fecha } from '../incidentes/etiquetas';

type Carga =
  | { readonly estado: 'cargando' }
  | { readonly estado: 'listo'; readonly datos: ResumenPanel }
  | { readonly estado: 'fallo'; readonly causa: 'red' | 'servicio' }
  | { readonly estado: 'sin-ambito' };

function Metrica({ etiqueta, valor, nota }: { etiqueta: string; valor: string; nota: string }) {
  return (
    <div className="metric">
      <span>{etiqueta}</span>
      <strong>{valor}</strong>
      <small>{nota}</small>
    </div>
  );
}

/**
 * Inicio del panel (P8): composicion del Dashboard del origen con las cifras de `GET /panel/resumen`,
 * calculadas en el ambito del rol. Sin datos de ejemplo: un cero es un cero calculado.
 */
export function InicioPanel({ onSesionVencida }: { onSesionVencida?: () => void }) {
  const [carga, setCarga] = useState<Carga>({ estado: 'cargando' });
  const [intento, setIntento] = useState(0);

  useEffect(() => {
    const control = new AbortController();
    api
      .resumenPanel(control.signal)
      .then((r) => {
        if (r.tipo === 'ok') setCarga({ estado: 'listo', datos: r.datos });
        else if (r.tipo === 'error' && r.estado === 401) onSesionVencida?.();
        else if (r.tipo === 'error' && r.estado === 403) setCarga({ estado: 'sin-ambito' });
        else setCarga({ estado: 'fallo', causa: r.tipo === 'red' ? 'red' : 'servicio' });
      })
      .catch(() => undefined);
    return () => control.abort();
  }, [intento, onSesionVencida]);

  if (carga.estado === 'cargando') {
    return (
      <p role="status" className="pendiente">
        <Icono nombre="reloj" />
        <span>Calculando el resumen…</span>
      </p>
    );
  }
  if (carga.estado === 'fallo') {
    return (
      <FalloDeConexion
        tipo={carga.causa}
        onReintentar={() => {
          setCarga({ estado: 'cargando' });
          setIntento((n) => n + 1);
        }}
      />
    );
  }
  if (carga.estado === 'sin-ambito') {
    return <p className="empty">Tu cuenta no tiene una sede habilitada; no hay resumen que mostrar.</p>;
  }
  const d = carga.datos;
  const nota = 'Últimos siete días · Hora de Perú';
  if (d.rol === 'operador') {
    return (
      <div className="page-stack">
        <nav className="quick-actions" aria-label="Acciones frecuentes">
          <Link to={rutaSeccion('operador', 'incidentes')}>
            <strong>Revisar reportes →</strong>
            <span>Consulta la bandeja y abre un caso para atenderlo.</span>
          </Link>
          <Link to={rutaSeccion('operador', 'mapa')}>
            <strong>Ubicar reportes →</strong>
            <span>Consulta los lugares y filtra los tipos de emergencia.</span>
          </Link>
        </nav>
        <div className="metric-grid">
          <Metrica etiqueta="Sin tomar" valor={String(d.sinTomar)} nota="Casos abiertos sin responsable de tu institución" />
          <Metrica etiqueta="Asignados a ti" valor={String(d.mios)} nota="Casos abiertos de los que eres responsable" />
          <Metrica etiqueta="En atención" valor={String(d.porEstado.EN_ATENCION)} nota={`Registrados: ${d.porEstado.REGISTRADO} · En revisión: ${d.porEstado.EN_REVISION}`} />
          <Metrica
            etiqueta="Cerrados"
            valor={String(d.cerrados7d.ATENDIDO + d.cerrados7d.DESCARTADO)}
            nota={`Atendidos: ${d.cerrados7d.ATENDIDO} · Descartados: ${d.cerrados7d.DESCARTADO} · últimos 7 días`}
          />
        </div>
        <p className="map-note">Casos en que participa tu sede dentro de su ámbito · {nota}</p>
        <section className="panel" aria-labelledby="titulo-recientes">
          <div className="panel-heading">
            <div>
              <span className="eyebrow">Bandeja</span>
              <h2 id="titulo-recientes">Incidentes recientes</h2>
            </div>
            <Link className="text-link" to={rutaSeccion('operador', 'incidentes')}>
              Ver todos →
            </Link>
          </div>
          {d.recientes.length ? (
            <ul className="recent-incidents">
              {d.recientes.map((r) => (
                <li key={r.id}>
                  <Link className="recent-incident" to={`${rutaSeccion('operador', 'incidentes')}/${r.id}`}>
                    <span className="recent-incident-title">
                      <strong>{r.categoria?.trim() || 'Categoría no disponible'}</strong>
                      <small>
                        {r.referencia} · {fecha(r.registradoEn)}
                      </small>
                    </span>
                    <ul className="incident-indicators" aria-label="Indicadores">
                      <li className="pill">{ESTADO[r.estado]}</li>
                      <li className={`priority-badge ${PRIORIDAD[r.prioridad].clase}`}>
                        <Icono nombre={PRIORIDAD[r.prioridad].icono} />
                        <span>Prioridad: {PRIORIDAD[r.prioridad].texto}</span>
                      </li>
                    </ul>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="empty">No hay incidentes recientes para tu sede.</p>
          )}
        </section>
      </div>
    );
  }
  return (
    <div className="page-stack">
      <div className="metric-grid">
        <Metrica etiqueta="Designaciones pendientes" valor={String(d.designacionesPendientes)} nota="Casos abiertos sin sede asignada" />
        <Metrica etiqueta="Reasignaciones pendientes" valor={String(d.reasignacionesPendientes)} nota="Responsables que ya no están disponibles" />
        <Metrica etiqueta="Sedes operativas" valor={String(d.sedesOperativas)} nota={`Operadores activos: ${d.operadoresActivos}`} />
        <Metrica
          etiqueta="Tiempo hasta la asignación"
          valor={d.minutosHastaAsignacion === null ? 'Sin datos' : `${d.minutosHastaAsignacion.toLocaleString('es-PE')} min`}
          nota="Promedio de los incidentes registrados en 7 días"
        />
      </div>
      <div className="metric-grid">
        <Metrica etiqueta="Registrados" valor={String(d.porEstado.REGISTRADO)} nota="Abiertos en el área piloto" />
        <Metrica etiqueta="En revisión" valor={String(d.porEstado.EN_REVISION)} nota="Abiertos en el área piloto" />
        <Metrica etiqueta="En atención" valor={String(d.porEstado.EN_ATENCION)} nota="Abiertos en el área piloto" />
        <Metrica
          etiqueta="Cerrados"
          valor={String(d.cerrados7d.ATENDIDO + d.cerrados7d.DESCARTADO)}
          nota={`Atendidos: ${d.cerrados7d.ATENDIDO} · Descartados: ${d.cerrados7d.DESCARTADO}`}
        />
      </div>
      <p className="map-note">
        Área piloto · {nota}. Sin datos sanitarios ni descripciones.{' '}
        <Boton variante="enlace" onClick={() => setIntento((n) => n + 1)}>
          Actualizar
        </Boton>
      </p>
    </div>
  );
}
