import express, { type Router } from 'express';

/**
 * Comprobacion de salud para el balanceador (cambio despliegue-aws, spec `plataforma/despliegue-nube`).
 * Publica, sin sesion ni limite. 200 si la base responde dentro del plazo; 503 si no. El cuerpo solo
 * indica el estado: nunca versiones, host, cadena de conexion ni el nombre del error.
 */
export function crearRouterSalud(sondearBase: () => Promise<unknown>, plazoMs = 2000): Router {
  const router = express.Router();
  router.get('/salud', async (_req, res) => {
    res.set('Cache-Control', 'no-store');
    let temporizador: NodeJS.Timeout | undefined;
    const plazo = new Promise<never>((_, rechazar) => {
      temporizador = setTimeout(() => rechazar(new Error('plazo')), plazoMs);
    });
    try {
      await Promise.race([sondearBase(), plazo]);
      res.status(200).json({ estado: 'ok' });
    } catch {
      res.status(503).json({ estado: 'degradado' });
    } finally {
      clearTimeout(temporizador);
    }
  });
  return router;
}
