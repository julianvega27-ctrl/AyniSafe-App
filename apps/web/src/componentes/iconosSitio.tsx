import type { ReactNode } from 'react';

export type NombreIconoSitio = 'descarga' | 'telefono-movil' | 'monitor' | 'escudo' | 'flecha' | 'enviar' | 'correo' | 'telefono' | 'lugar' | 'check' | 'menu' | 'cerrar';

const TRAZOS: Readonly<Record<NombreIconoSitio, ReactNode>> = {
  descarga: <><path d="M12 4v11" /><path d="m7 11 5 5 5-5" /><path d="M5 20h14" /></>,
  'telefono-movil': <><rect x="6" y="2" width="12" height="20" rx="3" /><path d="M11 18h2" /></>,
  monitor: <><rect x="3" y="4" width="18" height="12" rx="2" /><path d="M8 20h8" /><path d="M12 16v4" /></>,
  escudo: <><path d="M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6Z" /><path d="m9 12 2 2 4-4" /></>,
  flecha: <><path d="M5 12h14" /><path d="m13 6 6 6-6 6" /></>,
  enviar: <><path d="M21 3 10 14" /><path d="m21 3-7 18-4-7-7-4Z" /></>,
  correo: <><rect x="3" y="5" width="18" height="14" rx="2" /><path d="m4 7 8 6 8-6" /></>,
  telefono: <path d="M5 4h4l2 5-3 2a13 13 0 0 0 5 5l2-3 5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2Z" />,
  lugar: <><path d="M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11Z" /><circle cx="12" cy="10" r="2.5" /></>,
  check: <path d="m5 12 5 5 9-10" />,
  menu: <path d="M4 7h16M4 12h16M4 17h16" />,
  cerrar: <path d="m6 6 12 12M18 6 6 18" />,
};

/** Iconos decorativos de la pagina publica: el significado va siempre en texto. */
export function IconoSitio({ nombre }: { readonly nombre: NombreIconoSitio }) {
  return (
    <svg className="icono" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      {TRAZOS[nombre]}
    </svg>
  );
}
