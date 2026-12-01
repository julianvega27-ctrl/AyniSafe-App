import { useCallback, useEffect, useState } from 'react';
import { api, type ContactoPublico, type ContenidoPublico } from '../api/cliente';
import { BotonEnlace } from '../componentes/Boton';
import { Estructura, useTitulo } from '../componentes/Estructura';
import { FalloDeConexion } from '../componentes/FalloDeConexion';
import { Icono } from '../componentes/iconos';
import { useSesion } from '../sesion/SesionContexto';

type Carga =
  | { readonly estado: 'cargando' }
  | { readonly estado: 'listo'; readonly contenido: ContenidoPublico }
  | { readonly estado: 'fallo'; readonly causa: 'red' | 'servicio' | 'respuesta' };

/** Secciones sin texto aprobado: se declara que aun no estan disponibles, nunca un texto de reemplazo. */
function NoDisponible() {
  return (
    <p className="pendiente">
      <Icono nombre="reloj" />
      <span>Aún no disponible</span>
    </p>
  );
}

/**
 * Capacidades de codigo implementadas en esta version (spec web/portada-publica, «Estado de la
 * plataforma fiel a las capacidades implementadas»). Solo cambian con un despliegue: cada cambio que
 * incorpore o retire una capacidad ciudadana MUST revisar esta lista y su prueba.
 */
const CAPACIDADES: readonly string[] = [
  'Cuenta y perfil ciudadano',
  'Reporte de incidentes desde la app',
  'Seguimiento de reportes',
  'Mapa de incidentes en la app',
  'Alertas y avisos en la app',
  'Acceso institucional y panel',
];

type FilaEstado = { readonly texto: string; readonly disponible: boolean };

/**
 * Los contactos dependen de un dato publicable, no de codigo: se derivan del contenido cargado. Sin
 * contenido (cargando o fallo) se omiten, para no afirmar un estado que no se conoce.
 */
function filasEstado(contenido: ContenidoPublico | null): readonly FilaEstado[] {
  const filas: FilaEstado[] = CAPACIDADES.map((texto) => ({ texto, disponible: true }));
  if (contenido?.contactos) {
    filas.push({ texto: 'Contactos de emergencia', disponible: (contenido.contactos.items?.length ?? 0) > 0 });
  }
  return filas;
}

/** Estado de la plataforma en rejilla compacta (portada-pasos-emergencia), con «En esta versión» en cada fila. */
function EstadoActual({ contenido }: { readonly contenido: ContenidoPublico | null }) {
  return (
    <aside className="estado" aria-labelledby="titulo-estado">
      <p id="titulo-estado" className="estado__titulo">
        Estado de la plataforma
      </p>
      <ul className="estado__lista">
        {filasEstado(contenido).map((e) => (
          <li key={e.texto} className="estado__fila">
            <Icono nombre={e.disponible ? 'exito' : 'reloj'} />
            <span className="estado__texto">{e.texto}</span>
            <span className="estado__marca">{e.disponible ? 'En esta versión' : 'Aún no disponible'}</span>
          </li>
        ))}
      </ul>
    </aside>
  );
}

const guiaAprobada = (c: ContenidoPublico) => (c.guia?.estado === 'aprobado' ? c.guia : null);

/**
 * Franja de emergencia (portada-pasos-emergencia): el aviso aprobado de la guia y los contactos publicados
 * de todo el piloto, cada uno con un enlace para llamar. Sin aviso ni contactos no se muestra.
 */
function FranjaEmergencia({ contenido }: { readonly contenido: ContenidoPublico }) {
  const aviso = guiaAprobada(contenido)?.aviso;
  const contactos: readonly ContactoPublico[] =
    contenido.contactos?.estado === 'aprobado' ? (contenido.contactos.items ?? []).filter((c) => c.distritoId === null) : [];
  if (!aviso && contactos.length === 0) return null;
  return (
    <section className="franja-emergencia" aria-labelledby="titulo-emergencia">
      <h2 id="titulo-emergencia" className="solo-lectores">
        En una emergencia
      </h2>
      {aviso ? (
        <p className="franja-emergencia__aviso">
          <Icono nombre="aviso" />
          <span>{aviso}</span>
        </p>
      ) : null}
      {contactos.length ? (
        <ul className="franja-emergencia__contactos" aria-label="Contactos de emergencia de todo el piloto">
          {contactos.map((c) => (
            <li key={`${c.institucion}-${c.numero}`}>
              <a className="contacto-emergencia" href={`tel:${c.numero}`}>
                <span className="solo-lectores">Llamar a </span>
                <span className="contacto-emergencia__institucion">{c.institucion}</span>
                <span className="solo-lectores"> al </span>
                <span className="contacto-emergencia__numero">{c.numero}</span>
                <span className="contacto-emergencia__nombre">{c.nombre}</span>
              </a>
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}

/**
 * «Cómo funciona» (portada-pasos-emergencia): con la guia aprobada, cuatro pasos en lista ordenada y la nota
 * del piloto; si no, el parrafo de funcionamiento aprobado. El alcance del piloto va como linea compacta.
 */
function ComoFunciona({ contenido }: { readonly contenido: ContenidoPublico }) {
  const guia = guiaAprobada(contenido);
  const { app, piloto } = contenido;
  return (
    <section className="welcome-how como-funciona" aria-labelledby="funcionamiento">
      <h2 id="funcionamiento">Cómo funciona</h2>
      {guia?.pasos ? (
        <>
          <ol className="welcome-steps welcome-steps--cuatro" aria-label="Pasos para usar AyniSafe">
            {guia.pasos.map((p, i) => (
              <li key={p.titulo}>
                <span className="paso-numero" aria-hidden="true">
                  {i + 1}
                </span>
                <h3>{p.titulo}</h3>
                <p>{p.texto}</p>
              </li>
            ))}
          </ol>
          {guia.notaPiloto ? <p className="como-funciona__nota">{guia.notaPiloto}</p> : null}
        </>
      ) : app.estado === 'aprobado' && app.funcionamiento ? (
        <p className="como-funciona__parrafo">{app.funcionamiento}</p>
      ) : (
        <NoDisponible />
      )}
      <article className="portada-alcance" aria-labelledby="piloto">
        <h3 id="piloto">Alcance del piloto</h3>
        {piloto.estado === 'aprobado' && piloto.texto ? <p>{piloto.texto}</p> : <NoDisponible />}
      </article>
    </section>
  );
}

/**
 * Portada publica (RF38): accesible sin sesion y separada del panel. Todo su texto de finalidad,
 * funcionamiento, guia, alcance del piloto y desarrolladores sale de `GET /publico/contenido`; los unicos
 * numeros son los contactos publicados.
 */
export function Portada() {
  useTitulo('');
  const { sesion } = useSesion();
  const [carga, setCarga] = useState<Carga>({ estado: 'cargando' });
  const [intento, setIntento] = useState(0);

  const cargar = useCallback(() => {
    setCarga({ estado: 'cargando' });
    setIntento((n) => n + 1);
  }, []);

  useEffect(() => {
    const control = new AbortController();
    api
      .contenidoPublico(control.signal)
      .then((r) => {
        if (r.tipo === 'ok') setCarga({ estado: 'listo', contenido: r.datos });
        else if (r.tipo === 'red') setCarga({ estado: 'fallo', causa: 'red' });
        else if (r.tipo === 'servicio') setCarga({ estado: 'fallo', causa: 'servicio' });
        else setCarga({ estado: 'fallo', causa: 'respuesta' });
      })
      .catch(() => {
        /* cancelada al salir de la pagina */
      });
    return () => control.abort();
  }, [intento]);

  const autenticado = sesion.estado === 'autenticado';
  const acciones = autenticado ? (
    <BotonEnlace to="/panel">Ir a mi panel</BotonEnlace>
  ) : (
    <BotonEnlace to="/acceso">Acceso institucional</BotonEnlace>
  );

  return (
    <Estructura completa acciones={acciones}>
      <section className="welcome-hero" aria-labelledby="titulo-portada">
        <div className="welcome-copy">
          <span className="welcome-tag">AYNISAFE · AYACUCHO</span>
          <h1 id="titulo-portada">AyniSafe<br /><em>Cuidarnos es tarea de todos</em></h1>
          <h2 id="finalidad" className="solo-lectores">Finalidad</h2>
          {carga.estado === 'listo' ? (
            carga.contenido.app.estado === 'aprobado' && carga.contenido.app.finalidad
              ? <p>{carga.contenido.app.finalidad}</p> : <NoDisponible />
          ) : null}
          {/* El acceso institucional queda en la cabecera y en el bloque final. */}
          <div className="welcome-actions">
            <a className="boton" href="#funcionamiento">Conocer la plataforma <span aria-hidden="true">↓</span></a>
          </div>
        </div>
        <figure className="welcome-art">
          <img src="/community-hero.png" alt="Ilustración de una ciudadana y equipos médicos, de bomberos y municipales en una plaza de Ayacucho" fetchPriority="high" width="1536" height="1024" />
          <figcaption><Icono nombre="info" /> Cuidarnos es tarea de todos</figcaption>
        </figure>
      </section>

      {carga.estado === 'cargando' ? (
        <div className="estado-carga">
          <p role="status" className="pendiente">
            <Icono nombre="reloj" />
            <span>Cargando información…</span>
          </p>
          <div className="esqueleto" aria-hidden="true" />
        </div>
      ) : null}

      {carga.estado === 'fallo' ? (
        <div className="estado-carga">
          {carga.causa === 'respuesta' ? (
            <FalloDeConexion tipo="servicio" onReintentar={cargar} />
          ) : (
            <FalloDeConexion tipo={carga.causa} onReintentar={cargar} />
          )}
        </div>
      ) : null}

      {carga.estado === 'listo' ? (
        <>
          <FranjaEmergencia contenido={carga.contenido} />
          <ComoFunciona contenido={carga.contenido} />
        </>
      ) : null}
      <EstadoActual contenido={carga.estado === 'listo' ? carga.contenido : null} />
      <section className="welcome-access" aria-labelledby="titulo-institucional">
        <div><h2 id="titulo-institucional">Acceso institucional</h2><p>Para administradores y operadores. Las cuentas se crean por invitación.</p></div>
        <BotonEnlace to={autenticado ? '/panel' : '/acceso'}>{autenticado ? 'Continuar a mi panel' : 'Iniciar sesión'} <span aria-hidden="true">→</span></BotonEnlace>
      </section>
      {carga.estado === 'listo' ? (
        <section className="portada-desarrolladores" aria-labelledby="desarrolladores">
          <h2 id="desarrolladores">Desarrolladores</h2>
          {carga.contenido.desarrolladores.estado === 'aprobado' && (carga.contenido.desarrolladores.personas?.length ?? 0) > 0 ? (
            <ul className="lista-simple">
              {carga.contenido.desarrolladores.personas?.map((p) => (
                <li key={`${p.nombre}-${p.rol}`}>
                  {p.nombre} — {p.rol}
                </li>
              ))}
            </ul>
          ) : (
            <NoDisponible />
          )}
        </section>
      ) : null}
    </Estructura>
  );
}
