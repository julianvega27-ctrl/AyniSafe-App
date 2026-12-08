import type { ReactNode } from 'react';

/** Iconos decorativos: el significado siempre se dice tambien con texto (aria-hidden). */
function Base({ children, clase = 'icono' }: { children: ReactNode; clase?: string }) {
  return (
    <svg className={clase} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      {children}
    </svg>
  );
}

export type NombreIcono =
  | 'info' | 'exito' | 'aviso' | 'error' | 'reloj' | 'candado' | 'ojo' | 'ojo-tachado' | 'usuario' | 'salir' | 'calendario'
  // Dashboard del administrador (07/12/2026).
  | 'portapapeles' | 'usuarios' | 'filtro' | 'tendencia' | 'bandera' | 'ubicacion' | 'capas' | 'edificio' | 'enlace' | 'actualizar'
  | 'barras' | 'documento' | 'sube' | 'baja'
  // Listas de incidentes en tarjetas (08/12/2026): icono por familia de categoria y estado.
  | 'lupa' | 'llama' | 'pulso' | 'mascara' | 'cruz' | 'auto' | 'gota' | 'escudo' | 'montana'
  // Reglas en tarjetas (08/12/2026).
  | 'campana' | 'telefono' | 'descarga'
  // Historial en tarjetas (08/12/2026): paginacion.
  | 'anterior' | 'siguiente';

export function Icono({ nombre, clase }: { nombre: NombreIcono; clase?: string }) {
  switch (nombre) {
    case 'info':
      return (
        <Base clase={clase}>
          <circle cx="12" cy="12" r="10" />
          <path d="M12 16v-5" />
          <path d="M12 8h.01" />
        </Base>
      );
    case 'exito':
      return (
        <Base clase={clase}>
          <circle cx="12" cy="12" r="10" />
          <path d="m8 12 3 3 5-6" />
        </Base>
      );
    case 'aviso':
      return (
        <Base clase={clase}>
          <path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z" />
          <path d="M12 9v4" />
          <path d="M12 17h.01" />
        </Base>
      );
    case 'error':
      return (
        <Base clase={clase}>
          <circle cx="12" cy="12" r="10" />
          <path d="m15 9-6 6" />
          <path d="m9 9 6 6" />
        </Base>
      );
    case 'telefono':
      return (
        <Base clase={clase}>
          <path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 1.9.7 2.8a2 2 0 0 1-.5 2.1L8 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.7 2z" />
        </Base>
      );
    case 'descarga':
      return (
        <Base clase={clase}>
          <path d="M12 3v12" />
          <path d="m7 10 5 5 5-5" />
          <path d="M5 21h14" />
        </Base>
      );
    case 'campana':
      return (
        <Base clase={clase}>
          <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
          <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
        </Base>
      );
    case 'reloj':
      return (
        <Base clase={clase}>
          <circle cx="12" cy="12" r="10" />
          <path d="M12 7v5l3 2" />
        </Base>
      );
    case 'salir':
      return (
        <Base clase={clase}>
          <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
          <path d="M16 17l5-5-5-5" />
          <path d="M21 12H9" />
        </Base>
      );
    case 'calendario':
      return (
        <Base clase={clase}>
          <rect x="3" y="5" width="18" height="16" rx="2" />
          <path d="M8 3v4" />
          <path d="M16 3v4" />
          <path d="M3 10h18" />
        </Base>
      );
    case 'usuario':
      return (
        <Base clase={clase}>
          <circle cx="12" cy="8" r="4" />
          <path d="M4 21v-1a6 6 0 0 1 6-6h4a6 6 0 0 1 6 6v1" />
        </Base>
      );
    case 'candado':
      return (
        <Base clase={clase}>
          <rect x="4" y="11" width="16" height="10" rx="2" />
          <path d="M8 11V7a4 4 0 0 1 8 0v4" />
        </Base>
      );
    // Mostrar/ocultar un dato restringido (consolidacion-telefono-contacto).
    case 'ojo':
      return (
        <Base clase={clase}>
          <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z" />
          <circle cx="12" cy="12" r="3" />
        </Base>
      );
    case 'ojo-tachado':
      return (
        <Base clase={clase}>
          <path d="M10.7 5.1A10.4 10.4 0 0 1 12 5c6.5 0 10 7 10 7a17 17 0 0 1-2.2 3.2" />
          <path d="M6.6 6.6A16.8 16.8 0 0 0 2 12s3.5 7 10 7a9.6 9.6 0 0 0 5.4-1.6" />
          <path d="M9.9 9.9a3 3 0 0 0 4.2 4.2" />
          <path d="m2 2 20 20" />
        </Base>
      );
    case 'portapapeles':
      return (
        <Base clase={clase}>
          <rect x="5" y="4" width="14" height="17" rx="2" />
          <path d="M9 4V3h6v1" />
          <path d="M9 11h6" />
          <path d="M9 15h4" />
        </Base>
      );
    case 'usuarios':
      return (
        <Base clase={clase}>
          <circle cx="9" cy="8" r="3.5" />
          <path d="M2.5 20v-.5A5.5 5.5 0 0 1 8 14h2a5.5 5.5 0 0 1 5.5 5.5v.5" />
          <path d="M16 4.5a3.5 3.5 0 0 1 0 7" />
          <path d="M18 14a5 5 0 0 1 3.5 5v1" />
        </Base>
      );
    case 'filtro':
      return (
        <Base clase={clase}>
          <path d="M3 4h18l-7 8.5V19l-4 2v-8.5Z" />
        </Base>
      );
    case 'tendencia':
      return (
        <Base clase={clase}>
          <path d="m3 17 6-6 4 4 8-8" />
          <path d="M15 7h6v6" />
        </Base>
      );
    case 'bandera':
      return (
        <Base clase={clase}>
          <path d="M5 21V4" />
          <path d="M5 4h11l-2 4 2 4H5" />
        </Base>
      );
    case 'ubicacion':
      return (
        <Base clase={clase}>
          <path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21Z" />
          <circle cx="12" cy="9.5" r="2.5" />
        </Base>
      );
    case 'capas':
      return (
        <Base clase={clase}>
          <path d="m12 3 9 5-9 5-9-5Z" />
          <path d="m3 13 9 5 9-5" />
        </Base>
      );
    case 'edificio':
      return (
        <Base clase={clase}>
          <path d="M3 21h18" />
          <path d="M4 10h16" />
          <path d="m12 3 8 5H4Z" />
          <path d="M6 10v8M10 10v8M14 10v8M18 10v8" />
        </Base>
      );
    case 'enlace':
      return (
        <Base clase={clase}>
          <path d="M10 13a5 5 0 0 0 7.1.5l3-3a5 5 0 0 0-7.1-7.1l-1.7 1.7" />
          <path d="M14 11a5 5 0 0 0-7.1-.5l-3 3a5 5 0 0 0 7.1 7.1l1.7-1.7" />
        </Base>
      );
    case 'actualizar':
      return (
        <Base clase={clase}>
          <path d="M20 11a8 8 0 0 0-14.6-4.5L3 9" />
          <path d="M3 4v5h5" />
          <path d="M4 13a8 8 0 0 0 14.6 4.5L21 15" />
          <path d="M21 20v-5h-5" />
        </Base>
      );
    case 'barras':
      return (
        <Base clase={clase}>
          <path d="M5 20v-6" />
          <path d="M12 20V8" />
          <path d="M19 20V4" />
        </Base>
      );
    case 'documento':
      return (
        <Base clase={clase}>
          <path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9Z" />
          <path d="M14 3v6h6" />
        </Base>
      );
    case 'sube':
      return (
        <Base clase={clase}>
          <path d="M7 17 17 7" />
          <path d="M8 7h9v9" />
        </Base>
      );
    case 'baja':
      return (
        <Base clase={clase}>
          <path d="M7 7l10 10" />
          <path d="M17 8v9H8" />
        </Base>
      );
    case 'anterior':
      return (
        <Base clase={clase}>
          <path d="m15 18-6-6 6-6" />
        </Base>
      );
    case 'siguiente':
      return (
        <Base clase={clase}>
          <path d="m9 18 6-6-6-6" />
        </Base>
      );
    case 'lupa':
      return (
        <Base clase={clase}>
          <circle cx="11" cy="11" r="7" />
          <path d="m20 20-3.5-3.5" />
        </Base>
      );
    case 'llama':
      return (
        <Base clase={clase}>
          <path d="M12 3c1 3 5 5.5 5 10a5 5 0 0 1-10 0c0-2 1-3.5 2-4.5 0 2 1 3 2 3 0-3-1-5.5 1-8.5Z" />
        </Base>
      );
    case 'pulso':
      return (
        <Base clase={clase}>
          <path d="M2 12h4l2-5 4 11 3-8 2 2h5" />
        </Base>
      );
    case 'mascara':
      return (
        <Base clase={clase}>
          <path d="M3 7c3-1.5 6-1.5 9 0 3-1.5 6-1.5 9 0v4c0 4-4 7-9 7s-9-3-9-7Z" />
          <path d="M7 11.5c1-.8 2-.8 3 0M14 11.5c1-.8 2-.8 3 0" />
        </Base>
      );
    case 'cruz':
      return (
        <Base clase={clase}>
          <path d="M9 3h6v6h6v6h-6v6H9v-6H3V9h6Z" />
        </Base>
      );
    case 'auto':
      return (
        <Base clase={clase}>
          <path d="M5 16h14v-4l-2-5H7l-2 5Z" />
          <path d="M3 12h18" />
          <circle cx="7.5" cy="16.5" r="1.5" />
          <circle cx="16.5" cy="16.5" r="1.5" />
        </Base>
      );
    case 'gota':
      return (
        <Base clase={clase}>
          <path d="M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11Z" />
        </Base>
      );
    case 'escudo':
      return (
        <Base clase={clase}>
          <path d="M12 3 4 6v5c0 5 3.5 8.5 8 10 4.5-1.5 8-5 8-10V6Z" />
        </Base>
      );
    case 'montana':
      return (
        <Base clase={clase}>
          <path d="m3 20 6-11 4 6 2-3 6 8Z" />
        </Base>
      );
  }
}
