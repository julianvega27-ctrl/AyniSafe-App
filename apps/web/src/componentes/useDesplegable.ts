import { useEffect, useRef, useState } from 'react';

/** Cierra un desplegable con Escape (devolviendo el foco al disparador), al pulsar fuera o al sacar el foco de su area. */
export function useDesplegable() {
  const [abierto, setAbierto] = useState(false);
  const area = useRef<HTMLDivElement>(null);
  const disparador = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!abierto) return;
    const fuera = (e: PointerEvent) => {
      if (!area.current?.contains(e.target as Node)) setAbierto(false);
    };
    const escape = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      setAbierto(false);
      disparador.current?.focus();
    };
    const foco = (e: FocusEvent) => {
      if (e.target instanceof Node && !area.current?.contains(e.target)) setAbierto(false);
    };
    document.addEventListener('pointerdown', fuera);
    document.addEventListener('keydown', escape);
    document.addEventListener('focusin', foco);
    return () => {
      document.removeEventListener('pointerdown', fuera);
      document.removeEventListener('keydown', escape);
      document.removeEventListener('focusin', foco);
    };
  }, [abierto]);
  return { abierto, setAbierto, area, disparador };
}
