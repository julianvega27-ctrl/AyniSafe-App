import { useId, type ReactNode } from 'react';
import { Boton } from './Boton';
import { Dialogo } from './Dialogo';
import { Icono } from './iconos';

/**
 * Tarjeta de alerta modal (DESIGN.md, «Errores como tarjeta»): una accion de la pantalla no se aplico.
 * Superficie del panel, icono y titulo con el rol de error (o de aviso) y un unico boton «Aceptar».
 * Escape tambien la cierra; el foco vuelve al control que provoco la accion.
 */
export function AlertaDialogo({ tipo = 'error', titulo, children, onAceptar }: {
  readonly tipo?: 'error' | 'aviso';
  readonly titulo: string;
  readonly children?: ReactNode;
  readonly onAceptar: () => void;
}) {
  const idTitulo = useId();
  const idTexto = useId();
  return (
    <Dialogo tituloId={idTitulo} ocupado={false} onCerrar={onAceptar} clase="dialogo--alerta" rol="alertdialog" descripcionId={children ? idTexto : undefined}>
      <div className={`alerta-dialogo alerta-dialogo--${tipo}`}>
        <Icono nombre={tipo} clase="alerta-dialogo__icono" />
        <div className="alerta-dialogo__cuerpo">
          <h3 id={idTitulo}>{titulo}</h3>
          {children ? <div id={idTexto}>{children}</div> : null}
        </div>
      </div>
      <div className="acciones-tarjeta alerta-dialogo__acciones">
        <Boton autoFocus onClick={onAceptar}>
          Aceptar
        </Boton>
      </div>
    </Dialogo>
  );
}
