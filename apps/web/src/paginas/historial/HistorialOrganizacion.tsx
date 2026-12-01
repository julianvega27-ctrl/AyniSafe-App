import { useEffect, useState } from 'react';
import { api, type AccionOrganizacion, type EntradaHistorialOrganizacion } from '../../api/cliente';
import { Boton } from '../../componentes/Boton';
import { Campo } from '../../componentes/Campo';
import { FalloDeConexion } from '../../componentes/FalloDeConexion';
import { Icono } from '../../componentes/iconos';
import { Mensaje } from '../../componentes/Mensaje';
import { INSTITUCION, fecha } from '../incidentes/etiquetas';
import { instante } from './periodo';

const ACCIONES: Record<AccionOrganizacion, string> = {
  institucion_actualizada: 'Institución actualizada',
  sede_creada: 'Sede creada',
  sede_actualizada: 'Sede actualizada',
  cobertura_reemplazada: 'Cobertura reemplazada',
  competencias_reemplazadas: 'Competencias reemplazadas',
  sede_habilitada: 'Sede habilitada para atención',
  sede_deshabilitada: 'Sede deshabilitada para atención',
  operador_agregado: 'Operador agregado',
  operador_suspendido: 'Operador suspendido',
  operador_reactivado: 'Operador reactivado',
  invitacion_reenviada: 'Invitación reenviada',
};

/** Nombres legibles de los campos cambiados (la API nunca envia sus valores). */
const CAMPOS: Readonly<Record<string, string>> = {
  nombre: 'nombre',
  contacto: 'contacto',
  activa: 'estado activo',
  direccion: 'dirección',
  distritoUbicacionId: 'distrito de ubicación',
  verificacion: 'verificación',
};

type Carga =
  | { readonly estado: 'cargando' }
  | { readonly estado: 'listo'; readonly datos: readonly EntradaHistorialOrganizacion[]; readonly siguiente: string | null }
  | { readonly estado: 'fallo'; readonly causa: 'red' | 'servicio' }
  | { readonly estado: 'invalido' };

function objeto(h: EntradaHistorialOrganizacion): string {
  const partes = [
    h.operador ? `Operador: ${h.operador.nombre ?? 'sin nombre'}` : null,
    h.sede ? `Sede: ${h.sede.nombre ?? 'sin nombre'}` : null,
    h.institucion ? INSTITUCION[h.institucion] : null,
  ];
  return partes.filter(Boolean).join(' · ');
}

/**
 * Consolidacion 12 (RF17, spec `web/panel-institucional`): cambios de organizacion del administrador con
 * `GET /administrador/organizacion/historial`. Periodo propio, linea de tiempo y paginacion por cursor.
 */
export function HistorialOrganizacion({ onSesionVencida }: { onSesionVencida?: () => void }) {
  const [desde, setDesde] = useState('');
  const [hasta, setHasta] = useState('');
  const [cursores, setCursores] = useState<readonly (string | null)[]>([null]);
  const [carga, setCarga] = useState<Carga>({ estado: 'cargando' });
  const [intento, setIntento] = useState(0);
  const cursor = cursores[cursores.length - 1] ?? null;

  useEffect(() => {
    const control = new AbortController();
    setCarga({ estado: 'cargando' });
    api
      .historialOrganizacion({ desde: instante(desde, false), hasta: instante(hasta, true), cursor }, control.signal)
      .then((r) => {
        if (r.tipo === 'ok') setCarga({ estado: 'listo', datos: r.datos.datos, siguiente: r.datos.siguiente });
        else if (r.tipo === 'error' && r.estado === 401) onSesionVencida?.();
        else if (r.tipo === 'error' && r.estado === 422) setCarga({ estado: 'invalido' });
        else setCarga({ estado: 'fallo', causa: r.tipo === 'red' ? 'red' : 'servicio' });
      })
      .catch(() => undefined);
    return () => control.abort();
  }, [desde, hasta, cursor, intento, onSesionVencida]);

  return (
    <section className="panel" aria-labelledby="titulo-organizacion">
      <div className="panel-heading">
        <h2 id="titulo-organizacion">Cambios de organización</h2>
      </div>
      <div className="map-filters">
        <Campo etiqueta="Desde" type="date" value={desde} onChange={(e) => { setDesde(e.target.value); setCursores([null]); }} />
        <Campo etiqueta="Hasta" type="date" value={hasta} onChange={(e) => { setHasta(e.target.value); setCursores([null]); }} />
      </div>
      <p className="map-note">
        Instituciones, sedes, coberturas, competencias, operadores e invitaciones. Se indica qué campos cambiaron, no sus valores. Sin
        fechas se muestran los últimos 7 días; el periodo máximo es de 31 días.
      </p>
      {carga.estado === 'cargando' ? (
        <p role="status" className="pendiente">
          <Icono nombre="reloj" />
          <span>Cargando cambios de organización…</span>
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
                  <strong>{ACCIONES[h.accion]}</strong>
                  <span>{objeto(h)}</span>
                  {h.campos.length ? <small>Campos: {h.campos.map((c) => CAMPOS[c] ?? c).join(', ')}</small> : null}
                  <span>
                    {h.actorNombre ?? 'Administración'} · {fecha(h.instante)}
                  </span>
                </li>
              ))}
            </ol>
          ) : (
            <p className="empty">No hay cambios de organización en este periodo.</p>
          )}
          <div className="acciones-tarjeta">
            <Boton variante="secundario" disabled={cursores.length < 2} onClick={() => setCursores((c) => c.slice(0, -1))}>
              Anterior
            </Boton>
            <span>
              Página {cursores.length} · {carga.datos.length} cambios
            </span>
            <Boton variante="secundario" disabled={!carga.siguiente} onClick={() => carga.siguiente && setCursores((c) => [...c, carga.siguiente])}>
              Siguiente
            </Boton>
          </div>
        </>
      ) : null}
    </section>
  );
}
