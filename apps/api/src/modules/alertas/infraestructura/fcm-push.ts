import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { cert, deleteApp, initializeApp, type App } from 'firebase-admin/app';
import { getMessaging } from 'firebase-admin/messaging';
import type { Logger } from '../../../compartido/logger';
import type { MensajePush, ProveedorPush, ResultadoPush } from '../aplicacion/puertos';

/** Codigos FCM que significan token invalido: se borra el dispositivo. */
const INVALIDOS = new Set(['messaging/registration-token-not-registered', 'messaging/invalid-registration-token', 'messaging/invalid-argument']);
/** Codigos transitorios (proveedor, cuota o red): la entrega se reintenta con la politica del Outbox. */
const TRANSITORIOS = new Set([
  'messaging/internal-error',
  'messaging/server-unavailable',
  'messaging/unknown-error',
  'messaging/message-rate-exceeded',
  'messaging/device-message-rate-exceeded',
  'app/network-error',
  'app/network-timeout',
]);
/** Rechazo de autenticacion o permisos: reintentar no lo arregla y el token no tiene la culpa. */
const RECHAZOS = new Set(['messaging/authentication-error', 'messaging/third-party-auth-error', 'messaging/mismatched-credential']);
/** `app/invalid-credential` cubre tambien fallos de red al pedir el token OAuth: solo estos son rechazo. */
const RECHAZO_OAUTH = /invalid_grant|invalid_client|unauthorized_client/;

const PROYECTO = /^[a-z][a-z0-9-]{5,40}$/;

type ClaseError = 'invalido' | 'rechazo' | 'transitorio' | 'permanente';

function clasificar(error: unknown): { clase: ClaseError; codigo: string } {
  const { code, message } = (error ?? {}) as { code?: unknown; message?: unknown };
  // Sin codigo del SDK (excepcion inesperada): se reintenta.
  if (typeof code !== 'string') return { clase: 'transitorio', codigo: 'desconocido' };
  if (INVALIDOS.has(code)) return { clase: 'invalido', codigo: code };
  if (RECHAZOS.has(code)) return { clase: 'rechazo', codigo: code };
  if (code === 'app/invalid-credential') {
    return { clase: RECHAZO_OAUTH.test(String(message)) ? 'rechazo' : 'transitorio', codigo: code };
  }
  return { clase: TRANSITORIOS.has(code) ? 'transitorio' : 'permanente', codigo: code };
}

export type MotivoPushDeshabilitado =
  | 'sin_configurar'
  | 'proyecto_invalido'
  | 'sin_credenciales'
  | 'credenciales_ilegibles'
  | 'credenciales_invalidas'
  | 'proyecto_distinto';

export type ConfiguracionFcm =
  | { readonly proveedor: ProveedorPush & { cerrar(): Promise<void> } }
  | { readonly proveedor: null; readonly motivo: MotivoPushDeshabilitado };

const deshabilitado = (motivo: MotivoPushDeshabilitado): ConfiguracionFcm => ({ proveedor: null, motivo });

/**
 * Proveedor FCM (ADR-008). Requiere `FCM_PROJECT_ID` y `GOOGLE_APPLICATION_CREDENTIALS` (ruta de la
 * cuenta de servicio, fuera del repositorio) del mismo proyecto; se comprueba al arrancar. Si algo falla
 * no lanza: devuelve el motivo, sin rutas ni contenido, y la API sigue sin push.
 * Adaptado de `apps/api/src/notifications/fcm.js` del origen (commit efc1bce), con el contrato destino.
 */
export function crearProveedorFcm(env: NodeJS.ProcessEnv, logger: Logger): ConfiguracionFcm {
  const proyecto = env.FCM_PROJECT_ID;
  if (!proyecto) return deshabilitado('sin_configurar');
  if (!PROYECTO.test(proyecto)) return deshabilitado('proyecto_invalido');
  const ruta = env.GOOGLE_APPLICATION_CREDENTIALS;
  if (!ruta) return deshabilitado('sin_credenciales');
  let texto: string;
  try {
    texto = readFileSync(ruta, 'utf8');
  } catch {
    return deshabilitado('credenciales_ilegibles');
  }
  let app: App;
  try {
    const cuenta = JSON.parse(texto) as Record<string, string>;
    if (cuenta.type !== 'service_account' || !cuenta.project_id) return deshabilitado('credenciales_invalidas');
    if (cuenta.project_id !== proyecto) return deshabilitado('proyecto_distinto');
    // `cert` valida el correo de la cuenta y la clave privada.
    app = initializeApp({ credential: cert(cuenta), projectId: proyecto }, `ayni-${randomUUID()}`);
  } catch {
    return deshabilitado('credenciales_invalidas');
  }
  const registrarRechazo = (codigo: string) => logger.registrar({ evento: 'entrega_evento', resultado: 'push_rechazado', error: codigo });
  return {
    proveedor: {
      async enviar(tokens: readonly string[], m: MensajePush): Promise<ResultadoPush> {
        try {
          const r = await getMessaging(app).sendEachForMulticast({
            tokens: [...tokens],
            notification: { title: m.titulo, body: m.mensaje },
            data: { ...m.datos },
            android: { priority: 'high' },
          });
          const invalidos: number[] = [];
          let transitorio = false;
          let rechazo: string | undefined;
          r.responses.forEach((x, i) => {
            if (!x.error) return;
            const { clase, codigo } = clasificar(x.error);
            if (clase === 'invalido') invalidos.push(i);
            if (clase === 'transitorio') transitorio = true;
            if (clase === 'rechazo') rechazo = codigo;
          });
          if (rechazo) registrarRechazo(rechazo);
          return { exito: r.successCount > 0, invalidos, transitorio };
        } catch (e) {
          const { clase, codigo } = clasificar(e);
          if (clase === 'rechazo') registrarRechazo(codigo);
          // Un fallo del envio completo no dice nada de los tokens: nunca se borran aqui.
          return { exito: false, invalidos: [], transitorio: clase !== 'rechazo' };
        }
      },
      cerrar: () => deleteApp(app),
    },
  };
}
