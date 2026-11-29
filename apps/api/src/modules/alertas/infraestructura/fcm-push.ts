import { randomUUID } from 'node:crypto';
import { applicationDefault, deleteApp, initializeApp, type App } from 'firebase-admin/app';
import { getMessaging } from 'firebase-admin/messaging';
import type { MensajePush, ProveedorPush, ResultadoPush } from '../aplicacion/puertos';

/** Codigos FCM que significan token invalido: se borra el dispositivo. */
const INVALIDOS = new Set(['messaging/registration-token-not-registered', 'messaging/invalid-registration-token', 'messaging/invalid-argument']);
/** Codigos transitorios: la entrega se reintenta con la politica del Outbox. */
const TRANSITORIOS = new Set(['messaging/internal-error', 'messaging/server-unavailable', 'messaging/unavailable', 'messaging/quota-exceeded']);

const PROYECTO = /^[a-z][a-z0-9-]{5,40}$/;

/**
 * Proveedor FCM (ADR-008). Credenciales por `GOOGLE_APPLICATION_CREDENTIALS` (ruta local de la cuenta
 * de servicio, fuera del repositorio) y `FCM_PROJECT_ID`. Sin proyecto devuelve null: no hay push.
 * Adaptado de `apps/api/src/notifications/fcm.js` del origen (commit efc1bce), con el contrato destino.
 */
export function crearProveedorFcm(env: NodeJS.ProcessEnv): (ProveedorPush & { cerrar(): Promise<void> }) | null {
  const proyecto = env.FCM_PROJECT_ID;
  if (!proyecto) return null;
  if (!PROYECTO.test(proyecto)) throw new Error('FCM_PROJECT_ID no es válido.');
  const app: App = initializeApp({ credential: applicationDefault(), projectId: proyecto }, `ayni-${randomUUID()}`);
  return {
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
        r.responses.forEach((x, i) => {
          const codigo = x.error?.code;
          if (codigo && INVALIDOS.has(codigo)) invalidos.push(i);
          if (codigo && TRANSITORIOS.has(codigo)) transitorio = true;
        });
        return { exito: r.successCount > 0, invalidos, transitorio };
      } catch {
        // Credenciales, red o proveedor caido: se reintenta.
        return { exito: false, invalidos: [], transitorio: true };
      }
    },
    cerrar: () => deleteApp(app),
  };
}
