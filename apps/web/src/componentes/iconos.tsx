import type { ReactNode } from 'react';

/** Iconos decorativos: el significado siempre se dice tambien con texto (aria-hidden). */
function Base({ children, clase = 'icono' }: { children: ReactNode; clase?: string }) {
  return (
    <svg className={clase} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      {children}
    </svg>
  );
}

export type NombreIcono = 'info' | 'exito' | 'aviso' | 'error' | 'reloj' | 'candado' | 'ojo' | 'ojo-tachado' | 'usuario' | 'salir' | 'calendario';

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
  }
}
