import 'dotenv/config';
import { crearPrismaClient } from '../src/modules/identidad/infraestructura/prisma-cliente';
import { PrismaMedicionAsistenteAdapter } from '../src/modules/reportes/infraestructura/prisma-medicion-asistente.adapter';

/**
 * EQ-22 (design D7): precision del asistente de redaccion sobre los incidentes verificados o cerrados
 * cuyo envio trae una sugerencia aplicada. Solo lectura sobre `DATABASE_URL`. Imprime en JSON cantidades y
 * porcentajes por categoria, sin referencias, fechas ni identificadores. Con la opcion D del ADR-012 solo
 * hay datos ficticios: la evidencia de entrega es el conjunto de evaluacion (tarea 4.2), no esta salida.
 */
async function main(): Promise<void> {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error('Define DATABASE_URL.');
  const prisma = crearPrismaClient(url);
  try {
    const medicion = await new PrismaMedicionAsistenteAdapter(prisma).medir();
    process.stdout.write(`${JSON.stringify(medicion, null, 2)}\n`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((e: unknown) => {
  process.stderr.write(`No se pudo medir: ${e instanceof Error ? e.message : 'error desconocido'}\n`);
  process.exitCode = 1;
});
