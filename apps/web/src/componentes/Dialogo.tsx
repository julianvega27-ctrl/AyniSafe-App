import { useEffect, useRef, type ReactNode } from 'react';

/** Diálogo nativo: foco contenido, Escape y retorno al control que lo abrió. */
export function Dialogo({ tituloId, ocupado, onCerrar, children, clase, rol, descripcionId }: {
  readonly tituloId: string;
  readonly ocupado: boolean;
  readonly onCerrar: () => void;
  readonly children: ReactNode;
  /** Variante central adicional (por ejemplo, `dialogo--alerta`). */
  readonly clase?: string;
  /** `alertdialog` para avisos que interrumpen y solo piden confirmar la lectura. */
  readonly rol?: 'alertdialog';
  readonly descripcionId?: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialogo = ref.current!;
    const previo = document.activeElement;
    // jsdom no implementa showModal; el navegador usa siempre el diálogo modal nativo.
    if (typeof dialogo.showModal === 'function') dialogo.showModal();
    else dialogo.setAttribute('open', '');
    return () => {
      if (typeof dialogo.close === 'function') dialogo.close();
      if (previo instanceof HTMLElement && previo.isConnected) previo.focus();
    };
  }, []);
  return <dialog ref={ref} className={clase ? `dialogo panel ${clase}` : 'dialogo panel'} role={rol} aria-labelledby={tituloId} aria-describedby={descripcionId} aria-modal="true" onKeyDown={e => {
    if (e.key !== 'Tab') return;
    const controles = [...e.currentTarget.querySelectorAll<HTMLElement>('button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), a[href], [tabindex="0"]')];
    const primero = controles[0];
    const ultimo = controles.at(-1);
    if (e.shiftKey && document.activeElement === primero) { e.preventDefault(); ultimo?.focus(); }
    else if (!e.shiftKey && document.activeElement === ultimo) { e.preventDefault(); primero?.focus(); }
  }} onCancel={e => {
    e.preventDefault();
    if (!ocupado) onCerrar();
  }}>{children}</dialog>;
}
