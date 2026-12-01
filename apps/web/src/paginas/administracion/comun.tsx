import { useCallback, useEffect, useId, useState, type FormEvent, type ReactNode } from 'react';
import type { Resultado } from '../../api/cliente';
import { AlertaDialogo } from '../../componentes/AlertaDialogo';
import { Boton } from '../../componentes/Boton';
import { CampoTextoLargo } from '../../componentes/Campo';
import { Dialogo } from '../../componentes/Dialogo';
import { FalloDeConexion } from '../../componentes/FalloDeConexion';
import { Icono } from '../../componentes/iconos';
import { Mensaje, type TipoMensaje } from '../../componentes/Mensaje';
import { useSesion } from '../../sesion/SesionContexto';

/**
 * Consolidacion 11: piezas comunes de las secciones Categorias, Reglas, Contactos y Cuentas.
 * Solo componentes y clases existentes (`panel`, `form-grid`, `acciones-tarjeta`, `Dialogo`, `Mensaje`).
 */

export const MOTIVO_MIN = 10;
export const MOTIVO_MAX = 500;

export interface AvisoAdmin {
  readonly tipo: TipoMensaje;
  readonly titulo: string;
  readonly texto?: string;
}

/** Mensajes de los conflictos (409) del panel del administrador. */
export const CONFLICTO_ADMIN: Readonly<Record<string, string>> = {
  SIN_CAMBIOS: 'El estado ya era ese: no se registró ningún cambio.',
  ULTIMA_CATEGORIA_ACTIVA: 'No se puede desactivar la única categoría activa: los reportes nuevos se quedarían sin categorías.',
  LIMITE_CONTACTOS: 'Puede haber como máximo 50 contactos activos. Desactiva alguno antes de agregar otro.',
  CORREO_NO_DISPONIBLE: 'Este correo no está disponible para una invitación.',
};

export function motivoInvalido(motivo: string): string | null {
  const n = [...motivo.trim()].length;
  return n < MOTIVO_MIN || n > MOTIVO_MAX ? `Escribe un motivo de ${MOTIVO_MIN} a ${MOTIVO_MAX} caracteres.` : null;
}

/** Fecha y hora legibles en hora de Peru. */
export function fechaHora(iso: string): string {
  return new Date(iso).toLocaleString('es-PE', {
    timeZone: 'America/Lima',
    dateStyle: 'medium',
    timeStyle: 'short',
  });
}

export type CargaAdmin<T> =
  | { readonly estado: 'cargando' }
  | { readonly estado: 'listo'; readonly datos: T }
  | { readonly estado: 'sin-permiso' }
  | { readonly estado: 'fallo'; readonly causa: 'red' | 'servicio' };

/** Carga una lectura del panel: 401 vence la sesion, 403 muestra «No tienes permiso», 5xx o red permiten reintentar. */
export function useCargaAdmin<T>(leer: (senal: AbortSignal) => Promise<Resultado<T>>): readonly [CargaAdmin<T>, () => void] {
  const { expirar } = useSesion();
  const [carga, setCarga] = useState<CargaAdmin<T>>({ estado: 'cargando' });
  const [intento, setIntento] = useState(0);
  const recargar = useCallback(() => setIntento((n) => n + 1), []);
  useEffect(() => {
    const control = new AbortController();
    leer(control.signal)
      .then((r) => {
        if (r.tipo === 'ok') setCarga({ estado: 'listo', datos: r.datos });
        else if (r.tipo === 'error' && r.estado === 401) expirar();
        else if (r.tipo === 'error' && r.estado === 403) setCarga({ estado: 'sin-permiso' });
        else
          setCarga({
            estado: 'fallo',
            causa: r.tipo === 'red' ? 'red' : 'servicio',
          });
      })
      .catch(() => {
        /* cancelada al salir de la seccion */
      });
    return () => control.abort();
    // `leer` es estable por pantalla; se relee al pedir otro intento.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [intento, expirar]);
  return [carga, recargar] as const;
}

/** Estados de carga, permiso y fallo; con datos, el contenido de la seccion. */
export function EstadoCarga<T>({
  carga,
  recargar,
  texto,
  children,
}: {
  carga: CargaAdmin<T>;
  recargar: () => void;
  texto: string;
  children: (datos: T) => ReactNode;
}) {
  if (carga.estado === 'cargando') {
    return (
      <p role="status" className="pendiente">
        <Icono nombre="reloj" />
        <span>{texto}</span>
      </p>
    );
  }
  if (carga.estado === 'sin-permiso') {
    return (
      <Mensaje tipo="error" titulo="No tienes permiso">
        Tu cuenta no puede consultar esta sección.
      </Mensaje>
    );
  }
  if (carga.estado === 'fallo') return <FalloDeConexion tipo={carga.causa} onReintentar={recargar} />;
  return <>{children(carga.datos)}</>;
}

/** Ajustes Sprint 2: un error se muestra como tarjeta modal con «Aceptar»; los resultados siguen en linea. */
export function AvisoAdminMensaje({ aviso, onCerrar }: { aviso: AvisoAdmin | null; onCerrar: () => void }) {
  if (!aviso) return null;
  if (aviso.tipo === 'error') {
    return (
      <AlertaDialogo titulo={aviso.titulo} onAceptar={onCerrar}>
        {aviso.texto ? <p>{aviso.texto}</p> : null}
      </AlertaDialogo>
    );
  }
  return (
    <Mensaje tipo={aviso.tipo} titulo={aviso.titulo}>
      {aviso.texto}
    </Mensaje>
  );
}

/** Traduce el resultado de una mutacion a un aviso; devuelve null si la sesion vencio (ya se redirige). */
export function avisoDeError(r: Exclude<Resultado<unknown>, { tipo: 'ok' }>, expirar: () => void): AvisoAdmin | null {
  if (r.tipo === 'error' && r.estado === 401) {
    expirar();
    return null;
  }
  if (r.tipo === 'error' && r.estado === 403)
    return {
      tipo: 'error',
      titulo: 'No tienes permiso',
      texto: 'Tu cuenta no puede hacer este cambio.',
    };
  if (r.tipo === 'error' && r.codigo && CONFLICTO_ADMIN[r.codigo])
    return {
      tipo: 'error',
      titulo: 'No se aplicó el cambio',
      texto: CONFLICTO_ADMIN[r.codigo],
    };
  if (r.tipo === 'error' && r.estado === 404)
    return {
      tipo: 'error',
      titulo: 'No se aplicó el cambio',
      texto: 'El recurso ya no existe. Recarga la sección.',
    };
  if (r.tipo === 'error') {
    const detalle = r.campos ? Object.values(r.campos).join(' ') : undefined;
    return {
      tipo: 'error',
      titulo: 'Revisa los datos',
      texto: detalle ?? 'La solicitud no es válida.',
    };
  }
  return {
    tipo: 'error',
    titulo: 'No pudimos confirmar el cambio',
    texto: 'Revisa tu conexión y recarga la sección antes de volver a intentarlo.',
  };
}

/**
 * Dialogo que pide el motivo y confirma una accion auditada. `onConfirmar` devuelve un mensaje de error para
 * mostrarlo dentro del dialogo (sin perder lo escrito) o null si la accion termino.
 */
export function DialogoMotivo({
  titulo,
  descripcion,
  accion,
  onConfirmar,
  onCancelar,
}: {
  titulo: string;
  descripcion?: ReactNode;
  accion: string;
  onConfirmar: (motivo: string) => Promise<string | null>;
  onCancelar: () => void;
}) {
  const idTitulo = useId();
  const [motivo, setMotivo] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [fallo, setFallo] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  async function enviar(e: FormEvent) {
    e.preventDefault();
    if (enviando) return;
    const invalido = motivoInvalido(motivo);
    setError(invalido);
    if (invalido) return;
    setEnviando(true);
    setFallo(null);
    const r = await onConfirmar(motivo.trim());
    setEnviando(false);
    if (r) setFallo(r);
  }

  return (
    <Dialogo tituloId={idTitulo} ocupado={enviando} onCerrar={onCancelar}>
      <form className="form-grid compact" onSubmit={(e) => void enviar(e)} aria-labelledby={idTitulo} noValidate>
        <h3 id={idTitulo} className="form-grid__completo">
          {titulo}
        </h3>
        {descripcion ? <p className="campo__ayuda form-grid__completo">{descripcion}</p> : null}
        {fallo ? (
          <div className="form-grid__completo">
            <Mensaje tipo="error" titulo="No se aplicó el cambio">
              {fallo}
            </Mensaje>
          </div>
        ) : null}
        <div className="form-grid__completo">
          <CampoTextoLargo
            etiqueta="Motivo"
            ayuda={`Entre ${MOTIVO_MIN} y ${MOTIVO_MAX} caracteres. Queda registrado con tu cuenta.`}
            value={motivo}
            maxLength={MOTIVO_MAX}
            rows={3}
            onChange={(e) => setMotivo(e.target.value)}
            error={error ?? undefined}
            required
          />
        </div>
        <div className="acciones-tarjeta form-grid__completo">
          <Boton type="submit" cargando={enviando}>
            {accion}
          </Boton>
          <Boton variante="secundario" onClick={onCancelar} disabled={enviando}>
            Cancelar
          </Boton>
        </div>
      </form>
    </Dialogo>
  );
}

/** Texto del motivo de un fallo de mutacion para mostrarlo dentro del dialogo. */
export function textoFallo(aviso: AvisoAdmin | null): string | null {
  return aviso ? (aviso.texto ?? aviso.titulo) : null;
}
