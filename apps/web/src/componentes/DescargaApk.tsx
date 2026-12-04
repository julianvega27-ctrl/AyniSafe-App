import { enlaceApk } from '../paginas/portada/datos';
import { Icono } from './iconos';
import { IconoSitio } from './iconosSitio';

interface Props {
  readonly texto: string;
  readonly clase: string;
  readonly icono: 'descarga' | 'telefono-movil';
}

/** Accion de descarga de la APK: enlace si esta configurado; si no, se declara no disponible y no navega. */
export function DescargaApk({ texto, clase, icono }: Props) {
  const url = enlaceApk();
  if (url) {
    return (
      <a className={`sitio-boton ${clase}`} href={url}>
        <IconoSitio nombre={icono} />
        <span>{texto}</span>
      </a>
    );
  }
  return (
    <button type="button" className={`sitio-boton ${clase} sitio-boton--no-disponible`} aria-disabled="true">
      <IconoSitio nombre={icono} />
      <span>
        {texto}
        <small>
          <Icono nombre="reloj" /> Aún no disponible
        </small>
      </span>
    </button>
  );
}
