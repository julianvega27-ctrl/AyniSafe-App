import type { ReactNode, Ref } from 'react';
import { Link, useLocation } from 'react-router';
import { useSesion } from '../sesion/SesionContexto';
import { DescargaApk } from './DescargaApk';

/** Rutas publicas con la cabecera y el pie de la pagina de inicio (DESIGN.md, «Portada pública»). */
export const RUTAS_SITIO: readonly string[] = ['/', '/privacidad', '/terminos'];

function Marca() {
  return (
    <Link to="/" className="sitio-marca">
      <img src="/logo-blanco.svg" alt="" width={44} height={44} />
      <span>AyniSafe</span>
    </Link>
  );
}

export function MarcoSitio({ children, principal }: { readonly children: ReactNode; readonly principal: Ref<HTMLElement> }) {
  const { pathname } = useLocation();
  const { sesion } = useSesion();
  const enInicio = pathname === '/';
  // En la portada son anclas de la misma pagina; desde las paginas legales vuelven a ella.
  const ancla = (id: string) => (enInicio ? `#${id}` : `/#${id}`);
  const panel = sesion.estado === 'autenticado' ? '/panel' : '/acceso';
  return (
    <div className="sitio">
      <a className="saltar" href="#contenido">
        Saltar al contenido
      </a>
      <header className="sitio-cabecera">
        <div className="sitio-ancho sitio-cabecera__interior">
          <Marca />
          <nav className="sitio-nav" aria-label="Secciones">
            <a href={ancla('inicio')} aria-current={enInicio ? 'page' : undefined}>Inicio</a>
            <a href={ancla('como-funciona')}>Cómo funciona</a>
            <a href={ancla('beneficios')}>Beneficios</a>
            <Link to={panel}>Panel Operador</Link>
            <a href={ancla('contacto')}>Contacto</a>
          </nav>
          <DescargaApk texto="Descargar app" clase="sitio-boton--oro" icono="descarga" />
        </div>
      </header>
      <main id="contenido" tabIndex={-1} ref={principal} className="principal--completa">
        {children}
      </main>
      <footer className="sitio-pie">
        <div className="sitio-ancho sitio-pie__interior">
          <div>
            <Marca />
            <p className="sitio-pie__lema">Cuidarnos es tarea de todos</p>
          </div>
          <p className="sitio-pie__frase">Por comunidades más seguras, juntas.</p>
          <nav className="sitio-pie__legal" aria-label="Información legal">
            <Link to="/terminos">Términos y condiciones</Link>
            <Link to="/privacidad">Política de privacidad</Link>
          </nav>
        </div>
      </footer>
    </div>
  );
}
