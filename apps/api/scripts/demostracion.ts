import 'dotenv/config';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { cargarConfigEvidencias } from '../src/config/entorno';
import { crearPrismaClient } from '../src/modules/identidad/infraestructura/prisma-cliente';
import { crearAlmacenEvidencias } from '../src/modules/reportes';
import { componerDemostracion } from './demostracion/composicion';
import { claveDe, retirar, sembrar } from './demostracion/sembrado';

/**
 * Datos de demostración del entorno AWS (openspec/changes/despliegue-aws, tarea 9.2).
 *
 *   npm run demostracion -- sembrar          crea cuentas, sedes de demostración e incidentes (idempotente)
 *   npm run demostracion -- retirar          borra solo lo sembrado (y sus fotos del almacén)
 *   npm run demostracion -- clave <correo>   muestra la contraseña de UNA cuenta sembrada, a pedido
 *
 * Variables: DATABASE_URL, DEMOSTRACION_SEMILLA (≥ 32 caracteres, vive en SSM), TRACKING_CODE_HMAC_SECRET,
 * RATE_LIMIT_HMAC_SECRET, WEB_ORIGIN, API_PUBLIC_URL y, para las fotos, EVIDENCIAS_ADAPTADOR y CLOUDINARY_*.
 * El dominio de los correos sale de WEB_ORIGIN (o DEMOSTRACION_DOMINIO). Nunca imprime contraseñas salvo
 * con `clave`, ni la cadena de conexión.
 *
 * Las fotos (generadas con IA) no se versionan ni entran en la imagen: se leen de DEMOSTRACION_FOTOS, que en
 * el servidor monta `aynisafe-tarea` desde el bucket privado de material; en local, de data/demostracion/fotos.
 */
const CARPETA_FOTOS = resolve(process.env.DEMOSTRACION_FOTOS?.trim() || resolve(__dirname, '../data/demostracion/fotos'));

function requerida(nombre: string, minimo = 1): string {
  const v = process.env[nombre]?.trim() ?? '';
  if (v.length < minimo) throw new Error(`Falta ${nombre}${minimo > 1 ? ` (mínimo ${minimo} caracteres)` : ''}.`);
  return v;
}

async function principal(): Promise<number> {
  const [comando, argumento] = process.argv.slice(2);
  const origenWeb = requerida('WEB_ORIGIN');
  const dominio = (process.env.DEMOSTRACION_DOMINIO?.trim() || new URL(origenWeb).hostname).toLowerCase();
  const semilla = requerida('DEMOSTRACION_SEMILLA', 32);

  if (comando === 'clave') {
    if (!argumento) throw new Error('Uso: demostracion clave <correo>');
    console.log(claveDe(semilla, argumento.trim().toLowerCase()));
    return 0;
  }
  if (comando !== 'sembrar' && comando !== 'retirar') throw new Error('Uso: demostracion sembrar | retirar | clave <correo>');

  const nodeEnv = process.env.NODE_ENV === 'production' ? 'production' : process.env.NODE_ENV === 'test' ? 'test' : 'development';
  const configEvidencias = cargarConfigEvidencias(process.env, nodeEnv);
  const almacen = crearAlmacenEvidencias(configEvidencias);
  const prisma = crearPrismaClient(requerida('DATABASE_URL'));
  try {
    if (comando === 'retirar') {
      const r = await retirar(prisma, dominio, almacen);
      console.log(`[demostracion] retiro: ${JSON.stringify(r)}`);
      return 0;
    }
    const { app, procesador, errores } = componerDemostracion({
      prisma,
      secretoLimitador: requerida('RATE_LIMIT_HMAC_SECRET', 32),
      secretoSeguimiento: requerida('TRACKING_CODE_HMAC_SECRET', 32),
      origenWeb,
      urlPublicaApi: process.env.API_PUBLIC_URL?.trim() || origenWeb,
      almacen,
      cuota: { maxBytes: configEvidencias.cuotaBytes, maxObjetos: configEvidencias.cuotaObjetos },
    });
    if (!almacen) console.log('[demostracion] aviso: sin almacén de evidencias; los casos se crean sin fotos.');
    const faltantes = new Set<string>();
    const r = await sembrar({
      prisma,
      app,
      procesador,
      dominio,
      semilla,
      origenWeb,
      foto: (archivo) => {
        if (!almacen) return null;
        const ruta = resolve(CARPETA_FOTOS, archivo);
        if (existsSync(ruta)) return readFileSync(ruta);
        faltantes.add(archivo);
        return null;
      },
      informar: (linea) => console.log(`[demostracion] ${linea}`),
    });
    console.log(`[demostracion] resultado: ${JSON.stringify(r)}`);
    if (faltantes.size > 0) console.log(`[demostracion] aviso: ${faltantes.size} fotos no encontradas en la carpeta; esos casos quedaron sin foto.`);
    if (errores().length > 0) console.log(`[demostracion] errores internos registrados: ${errores().join(', ')}`);
    return errores().length > 0 ? 1 : 0;
  } finally {
    await prisma.$disconnect();
  }
}

principal().then(
  (codigo) => process.exit(codigo),
  (e: unknown) => {
    // Solo el mensaje propio del script; los errores de Prisma pueden contener la conexión.
    const mensaje = e instanceof Error && !/postgres(ql)?:\/\//i.test(e.message) ? e.message : e instanceof Error ? e.name : 'desconocido';
    console.error(`[demostracion] error: ${mensaje}`);
    process.exit(1);
  },
);
