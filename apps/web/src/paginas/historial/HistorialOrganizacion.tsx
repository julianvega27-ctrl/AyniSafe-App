import { useEffect, useState } from 'react';
import { api, type AccionOrganizacion, type EntradaHistorialOrganizacion } from '../../api/cliente';
import { Boton } from '../../componentes/Boton';
import { CampoSeleccion } from '../../componentes/Campo';
import { SelectorPeriodo } from '../../componentes/SelectorPeriodo';
import { FalloDeConexion } from '../../componentes/FalloDeConexion';
import { Icono, type NombreIcono } from '../../componentes/iconos';
import { Mensaje } from '../../componentes/Mensaje';
import { Paginacion } from './Paginacion';
import { INSTITUCION, fecha } from '../incidentes/etiquetas';
import { ATAJOS, clasificar, horaDe, instante, periodoDeAtajo } from './periodo';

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
  restablecimiento_enviado: 'Restablecimiento de contraseña enviado',
};

/** Icono de cada tipo de cambio (decorativo: la acción siempre va escrita). */
const ICONO_ACCION: Record<AccionOrganizacion, NombreIcono> = {
  institucion_actualizada: 'escudo',
  sede_creada: 'edificio',
  sede_actualizada: 'edificio',
  cobertura_reemplazada: 'ubicacion',
  competencias_reemplazadas: 'capas',
  sede_habilitada: 'exito',
  sede_deshabilitada: 'candado',
  operador_agregado: 'usuario',
  operador_suspendido: 'candado',
  operador_reactivado: 'usuario',
  invitacion_reenviada: 'enlace',
  restablecimiento_enviado: 'candado',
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

type Agrupar = 'dia' | 'operador' | 'sede' | 'institucion' | 'accion';
const AGRUPAR: Record<Agrupar, string> = {
  dia: 'Día',
  operador: 'Operador',
  sede: 'Sede',
  institucion: 'Institución',
  accion: 'Acción',
};

function claveDe(modo: Agrupar, h: EntradaHistorialOrganizacion): string {
  switch (modo) {
    case 'operador':
      return h.operador ? (h.operador.nombre ?? 'Operador sin nombre') : 'Sin operador';
    case 'sede':
      return h.sede ? (h.sede.nombre ?? 'Sede sin nombre') : 'Sin sede';
    case 'institucion':
      return h.institucion ? INSTITUCION[h.institucion] : 'Sin institución';
    case 'accion':
      return ACCIONES[h.accion];
    default:
      return '';
  }
}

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
  const [agrupar, setAgrupar] = useState<Agrupar>('dia');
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
        <h2 id="titulo-organizacion" className="titulo-con-icono">
          <span className="titulo-con-icono__icono" aria-hidden="true">
            <Icono nombre="capas" />
          </span>
          Cambios de organización
        </h2>
      </div>
      <div className="filtros-rejilla">
        <SelectorPeriodo
          etiqueta="Periodo"
          desde={desde}
          hasta={hasta}
          maxDias={31}
          onChange={(d, h) => {
            setDesde(d);
            setHasta(h);
            setCursores([null]);
          }}
        />
        <CampoSeleccion etiqueta="Agrupar por" value={agrupar} onChange={(e) => setAgrupar(e.target.value as Agrupar)}>
          {Object.entries(AGRUPAR).map(([v, t]) => (
            <option key={v} value={v}>
              {t}
            </option>
          ))}
        </CampoSeleccion>
      </div>
      <div className="filtros-pie">
        <div className="filtros-acciones" role="group" aria-label="Atajos de periodo de organización">
          {ATAJOS.map((a) => (
            <Boton
              key={a.id}
              variante="secundario"
              onClick={() => {
                const p = periodoDeAtajo(a.dias);
                setDesde(p.desde);
                setHasta(p.hasta);
                setCursores([null]);
              }}
            >
              {a.etiqueta}
            </Boton>
          ))}
        </div>
      </div>
      <p className="filtros-resumen">
        {desde || hasta ? `Periodo: ${desde || 'últimos 7 días'} a ${hasta || 'hoy'}. ` : 'Sin fechas: últimos 7 días (máximo 31). '}
        Instituciones, sedes, coberturas, competencias, operadores e invitaciones; se indica qué campos cambiaron, no sus valores.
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
            <div className="historial-desplazable" role="region" aria-label="Cambios de organización, desplazable" tabIndex={0}>
              {clasificar(carga.datos, agrupar === 'dia', (h) => claveDe(agrupar, h)).map((g) => (
                <details key={g.id} className="historial-grupo actividad-grupo" open>
                  <summary>
                    <Icono nombre={agrupar === 'dia' ? 'calendario' : 'capas'} />
                    {g.titulo} · {g.entradas.length} {g.entradas.length === 1 ? 'cambio' : 'cambios'}
                  </summary>
                  <ol className="actividad-lista">
                    {g.entradas.map((h) => (
                      <li key={h.id} className="actividad-item">
                        <time className="actividad-item__hora" dateTime={h.instante}>
                          {agrupar === 'dia' ? horaDe(h.instante) : fecha(h.instante)}
                        </time>
                        <span className="actividad-item__icono" aria-hidden="true">
                          <Icono nombre={ICONO_ACCION[h.accion]} />
                        </span>
                        <div className="actividad-item__texto">
                          <strong>{ACCIONES[h.accion]}</strong>
                          <span>{objeto(h)}</span>
                          {h.campos.length ? <small>Campos: {h.campos.map((c) => CAMPOS[c] ?? c).join(', ')}</small> : null}
                          {h.motivo ? <small>Motivo: {h.motivo}</small> : null}
                        </div>
                        <span className="actividad-item__actor">
                          <Icono nombre="usuario" />
                          {h.actorNombre ?? 'Administración'}
                        </span>
                      </li>
                    ))}
                  </ol>
                </details>
              ))}
            </div>
          ) : (
            <p className="empty">No hay cambios de organización en este periodo.</p>
          )}
          <Paginacion
            anterior={cursores.length > 1 ? () => setCursores((c) => c.slice(0, -1)) : null}
            siguiente={carga.siguiente ? () => carga.siguiente && setCursores((c) => [...c, carga.siguiente]) : null}
          />
        </>
      ) : null}
    </section>
  );
}
