import { useEffect, useId, useState, type ComponentProps } from 'react';
import { Boton } from './Boton';

/**
 * Boton con su explicacion en una burbuja (Ajustes Sprint 2, DESIGN.md): aparece al pasar el cursor o al
 * enfocar el boton con el teclado, en lugar de ocupar la tarjeta como texto fijo. La explicacion queda
 * asociada con `aria-describedby`, asi que el lector de pantalla la lee siempre; Escape la oculta.
 */
export function BotonConAyuda({ ayuda, children, ...boton }: ComponentProps<typeof Boton> & { readonly ayuda: string }) {
  const id = useId();
  const [oculta, setOculta] = useState(false);
  useEffect(() => {
    if (!oculta) return;
    const reiniciar = () => setOculta(false);
    // Vuelve a estar disponible al siguiente paso del cursor o del foco.
    window.addEventListener('pointermove', reiniciar, { once: true });
    return () => window.removeEventListener('pointermove', reiniciar);
  }, [oculta]);
  return (
    <span
      className={oculta ? 'con-ayuda con-ayuda--oculta' : 'con-ayuda'}
      onKeyDown={(e) => {
        if (e.key === 'Escape') setOculta(true);
      }}
      onBlur={() => setOculta(false)}
    >
      <Boton {...boton} aria-describedby={id}>
        {children}
      </Boton>
      <span role="tooltip" id={id} className="con-ayuda__texto">
        {ayuda}
      </span>
    </span>
  );
}
