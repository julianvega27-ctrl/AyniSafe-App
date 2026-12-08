import { Boton } from '../../componentes/Boton';
import { Icono } from '../../componentes/iconos';

/** «Anterior» y «Siguiente» con chevrón (paginación por cursor); un botón sin destino queda deshabilitado. */
export function Paginacion({ anterior, siguiente }: { anterior: (() => void) | null; siguiente: (() => void) | null }) {
  return (
    <div className="acciones-tarjeta paginacion">
      <Boton variante="enlace" disabled={!anterior} onClick={() => anterior?.()}>
        <Icono nombre="anterior" />
        Anterior
      </Boton>
      <Boton variante="enlace" disabled={!siguiente} onClick={() => siguiente?.()}>
        Siguiente
        <Icono nombre="siguiente" />
      </Boton>
    </div>
  );
}
