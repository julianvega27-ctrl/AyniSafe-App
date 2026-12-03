import { generateKeyPairSync } from 'node:crypto';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeEach, describe, expect, it, jest } from '@jest/globals';
import type { EventoLog, Logger } from '../../src/compartido/logger';
import { crearProveedorFcm } from '../../src/modules/alertas/infraestructura/fcm-push';

// SDK de mensajeria sustituido: comprueba la configuracion y la clasificacion de errores; NO valida FCM real.
const mockEnviar = jest.fn<(mensaje: unknown) => Promise<unknown>>();
jest.mock('firebase-admin/messaging', () => ({ getMessaging: () => ({ sendEachForMulticast: mockEnviar }) }));

const PROYECTO = 'proyecto-de-prueba';
const carpeta = mkdtempSync(join(tmpdir(), 'ayni-fcm-'));
const { privateKey } = generateKeyPairSync('rsa', {
  modulusLength: 2048,
  privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
  publicKeyEncoding: { type: 'spki', format: 'pem' },
});
const cuenta = { type: 'service_account', project_id: PROYECTO, client_email: 'cuenta-identificable@ejemplo.com', private_key: privateKey };

function archivo(nombre: string, contenido: string): string {
  const ruta = join(carpeta, nombre);
  writeFileSync(ruta, contenido);
  return ruta;
}
const valida = archivo('valida.json', JSON.stringify(cuenta));

const eventos: EventoLog[] = [];
const logger: Logger = { registrar: (e) => void eventos.push(e) };
const crear = (ruta?: string, proyecto: string | undefined = PROYECTO) =>
  crearProveedorFcm({ FCM_PROJECT_ID: proyecto, GOOGLE_APPLICATION_CREDENTIALS: ruta }, logger);

beforeEach(() => {
  eventos.length = 0;
});
afterAll(() => rmSync(carpeta, { recursive: true, force: true }));

describe('configuracion al arrancar', () => {
  it.each([
    ['sin proyecto', () => crearProveedorFcm({}, logger), 'sin_configurar'],
    ['proyecto mal formado', () => crear(valida, 'NO VALE'), 'proyecto_invalido'],
    ['sin ruta', () => crear(undefined), 'sin_credenciales'],
    ['archivo ausente', () => crear(join(carpeta, 'no-existe.json')), 'credenciales_ilegibles'],
    ['JSON invalido', () => crear(archivo('rota.json', '{ no es json')), 'credenciales_invalidas'],
    ['no es cuenta de servicio', () => crear(archivo('otra.json', '{"project_info":{}}')), 'credenciales_invalidas'],
    ['sin clave privada', () => crear(archivo('sin-clave.json', JSON.stringify({ ...cuenta, private_key: undefined }))), 'credenciales_invalidas'],
    ['proyecto distinto', () => crear(valida, 'otro-proyecto'), 'proyecto_distinto'],
  ])('%s: sin proveedor y motivo sin rutas ni contenido', (_nombre, ejecutar, motivo) => {
    expect(ejecutar()).toEqual({ proveedor: null, motivo });
    expect(eventos).toHaveLength(0);
  });

  it('configuracion valida: hay proveedor', async () => {
    const { proveedor } = crear(valida);
    expect(proveedor).not.toBeNull();
    await proveedor!.cerrar();
  });
});

describe('clasificacion de errores del proveedor', () => {
  const mensaje = { titulo: 't', mensaje: 'm', datos: { avisoId: 'a1', tipo: 'ESTADO' } };
  async function enviar(...errores: ({ code: string; message?: string } | null)[]) {
    mockEnviar.mockResolvedValueOnce({
      successCount: errores.filter((e) => e === null).length,
      responses: errores.map((error) => (error ? { success: false, error } : { success: true })),
    });
    const { proveedor } = crear(valida);
    const r = await proveedor!.enviar(errores.map((_, i) => `token-identificable-${i}`), mensaje);
    await proveedor!.cerrar();
    return r;
  }

  it.each([
    [{ code: 'messaging/authentication-error' }],
    [{ code: 'messaging/third-party-auth-error' }],
    [{ code: 'messaging/mismatched-credential' }],
    [{ code: 'app/invalid-credential', message: 'invalid_grant: account not found' }],
  ])('rechazo %j: no transitorio, conserva tokens y se registra solo el codigo', async (error) => {
    expect(await enviar(error, error)).toEqual({ exito: false, invalidos: [], transitorio: false });
    expect(eventos).toEqual([{ evento: 'entrega_evento', resultado: 'push_rechazado', error: error.code }]);
  });

  it.each([
    [{ code: 'app/invalid-credential', message: 'getaddrinfo ENOTFOUND oauth2.googleapis.com' }],
    [{ code: 'app/network-error' }],
    [{ code: 'app/network-timeout' }],
    [{ code: 'messaging/server-unavailable' }],
    [{ code: 'messaging/message-rate-exceeded' }],
  ])('fallo %j: transitorio', async (error) => {
    expect(await enviar(error)).toEqual({ exito: false, invalidos: [], transitorio: true });
    expect(eventos).toHaveLength(0);
  });

  it('solo marca como invalido el token que FCM declara invalido', async () => {
    expect(await enviar(null, { code: 'messaging/registration-token-not-registered' })).toEqual({ exito: true, invalidos: [1], transitorio: false });
  });

  it.each([
    [{ code: 'messaging/authentication-error' }, false],
    [new Error('inesperado'), true],
  ])('excepcion del envio completo %j: sin borrar tokens', async (error, transitorio) => {
    mockEnviar.mockRejectedValueOnce(error);
    const { proveedor } = crear(valida);
    expect(await proveedor!.enviar(['t'], mensaje)).toEqual({ exito: false, invalidos: [], transitorio });
    await proveedor!.cerrar();
  });
});
