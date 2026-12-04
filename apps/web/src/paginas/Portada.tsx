import { useEffect } from 'react';
import { Link, useLocation } from 'react-router';
import { DescargaApk } from '../componentes/DescargaApk';
import { Estructura, useTitulo } from '../componentes/Estructura';
import { IconoSitio } from '../componentes/iconosSitio';
import { useSesion } from '../sesion/SesionContexto';
import { Contacto } from './portada/Contacto';
import { NUMEROS_EMERGENCIA } from './portada/datos';

const BENEFICIOS = [
  { icono: '06-icono-rapidez', titulo: 'Atención más rápida', texto: 'Tu reporte se dirige según tu distrito y el tipo de incidente.' },
  { icono: '07-icono-comunidad', titulo: 'Comunidad más segura', texto: 'Participa activamente en la prevención de incidentes.' },
  { icono: '08-icono-confianza', titulo: 'Información confiable', texto: 'Reportes georreferenciados y verificados.' },
  { icono: '09-icono-coordinacion', titulo: 'Respuesta coordinada', texto: 'Pensada para coordinar con PNP, Bomberos, SAMU y Serenazgo.' },
] as const;

const PASOS = [
  { imagen: '02-reporte-ciudadano', ancho: 600, alto: 603, alt: 'Ilustración de una ciudadana reportando desde su teléfono', titulo: 'Reporta', texto: 'Selecciona el tipo de incidente, registra la ubicación y envía tu reporte.' },
  { imagen: '03-operador-atencion', ancho: 640, alto: 424, alt: 'Ilustración de un operador revisando reportes en su computadora', titulo: 'Se atiende', texto: 'Un operador valida y coordina la atención con la institución correspondiente.' },
  { imagen: '04-personal-respuesta', ancho: 640, alto: 415, alt: 'Ilustración de personal policial, de bomberos y de salud', titulo: 'Se resuelve', texto: 'El operador registra la atención y el cierre; tú sigues el estado.' },
] as const;

const FUNCIONES_PANEL = [
  'Visualización de reportes en tiempo real',
  'Asignación y seguimiento de casos',
  'Mapa de incidentes georreferenciados',
  'Indicadores y reportes de atención',
] as const;

/**
 * Pagina de inicio publica (RF38), segun el mockup registrado en DESIGN.md. Sus textos son propios
 * de la web: se muestra completa sin depender de la API.
 */
export function Portada() {
  useTitulo('');
  const { sesion } = useSesion();
  const { hash } = useLocation();
  const panel = sesion.estado === 'autenticado' ? '/panel' : '/acceso';

  // Al llegar desde una pagina legal con ancla (`/#contacto`), la seccion aun no existia al cargar.
  useEffect(() => {
    if (hash) document.getElementById(hash.slice(1))?.scrollIntoView?.();
  }, [hash]);

  return (
    <Estructura completa>
      <section id="inicio" className="sitio-hero" aria-labelledby="titulo-portada">
        <img className="sitio-hero__fondo" src="/portada/00-fondo-hero.webp" alt="" width={1672} height={941} />
        <div className="sitio-ancho sitio-hero__rejilla">
          <div className="sitio-hero__texto">
            <p className="sitio-etiqueta"><IconoSitio nombre="escudo" /> Seguridad ciudadana colaborativa</p>
            <h1 id="titulo-portada">Reporta incidentes en tu localidad, <br />
              <em>rápido y seguro</em></h1>
            <p className="sitio-hero__descripcion">
              <strong>AyniSafe</strong> es la aplicación móvil que te permite reportar asaltos, accidentes, incendios y otros incidentes desde tu celular, para facilitar una atención coordinada.
            </p>
            <div className="sitio-hero__acciones">
              <DescargaApk texto="Descargar la app" clase="sitio-boton--verde" icono="telefono-movil" />
              <Link className="sitio-boton sitio-boton--borde" to={panel}>
                <IconoSitio nombre="monitor" />
                <span>Ir al panel operador</span>
              </Link>
            </div>
            <p className="sitio-insignia">APK para Android · GitHub Releases</p>
            <p className="sitio-emergencia">
              AyniSafe no reemplaza al{' '}
              {NUMEROS_EMERGENCIA.map((n, i) => (
                <span key={n}>
                  <a href={`tel:${n}`}>{n}</a>
                  {i === 0 ? ', ' : i === 1 ? ' ni ' : ''}
                </span>
              ))}
              . En una emergencia, llama.
            </p>
          </div>
          <figure className="sitio-hero__arte">
            <img
              src="/portada/01-hero-app-y-panel.webp"
              alt="Imagen ilustrativa: la app AyniSafe en un teléfono y el panel de operadores en un portátil, con datos de ejemplo"
              width={1300}
              height={920}
              fetchPriority="high"
            />
          </figure>
        </div>
      </section>

      <section id="beneficios" className="sitio-seccion" aria-labelledby="titulo-beneficios">
        <div className="sitio-ancho">
          <h2 id="titulo-beneficios" className="sitio-titulo">¿Por qué usar AyniSafe?</h2>
          <ul className="sitio-beneficios">
            {BENEFICIOS.map((b) => (
              <li key={b.titulo}>
                <img src={`/portada/${b.icono}.webp`} alt="" width={64} height={64} />
                <h3>{b.titulo}</h3>
                <p>{b.texto}</p>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section id="como-funciona" className="sitio-seccion" aria-labelledby="titulo-funcionamiento">
        <div className="sitio-ancho">
          <h2 id="titulo-funcionamiento" className="sitio-titulo">¿Cómo funciona?</h2>
          <ol className="sitio-pasos">
            {PASOS.map((p, i) => (
              <li key={p.titulo}>
                <img src={`/portada/${p.imagen}.webp`} alt={p.alt} width={p.ancho} height={p.alto} loading="lazy" />
                <div className="sitio-pasos__texto">
                  <span className="sitio-pasos__numero" aria-hidden="true">{i + 1}</span>
                  <div>
                    <h3>{p.titulo}</h3>
                    <p>{p.texto}</p>
                  </div>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="sitio-seccion" aria-labelledby="titulo-panel">
        <div className="sitio-ancho">
          <div className="sitio-panel">
            <img src="/portada/05-panel-operador.webp" alt="Imagen ilustrativa del panel de operadores con datos de ejemplo" width={1100} height={688} loading="lazy" />
            <div className="sitio-panel__texto">
              <h2 id="titulo-panel">
                <span className="sitio-panel__icono"><IconoSitio nombre="monitor" /></span> Panel web para operadores
              </h2>
              <p>Gestiona, coordina y da seguimiento a los incidentes de tu localidad en un solo lugar.</p>
              <ul>
                {FUNCIONES_PANEL.map((f) => (
                  <li key={f}>
                    <span className="sitio-panel__check"><IconoSitio nombre="check" /></span>
                    {f}
                  </li>
                ))}
              </ul>
              <Link className="sitio-boton sitio-boton--borde sitio-panel__accion" to={panel}>
                <span>Conocer el panel</span>
                <IconoSitio nombre="flecha" />
              </Link>
            </div>
          </div>
        </div>
      </section>

      <Contacto />
    </Estructura>
  );
}
