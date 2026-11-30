import type {
  AdministracionCuentasPort,
  ResultadoCambioEstado,
} from '../aplicacion/puertos/administracion-cuentas.port';
import type { ContextoTransaccional } from '../aplicacion/puertos/envios-correo.port';
import type {
  CambioEstadoCuenta,
  CuentaCiudadanaVista,
  EstadoCuentaCiudadana,
} from '../dominio/administracion-cuentas';
import { ServicioNoDisponibleError } from '../dominio/errores';
import type { PrismaClient } from './prisma-cliente';

interface FilaCuenta {
  id: string;
  nombre: string;
  correo: string;
  estado: string;
  creada_en: Date;
}

const vista = (f: FilaCuenta): CuentaCiudadanaVista => ({
  id: f.id,
  nombre: f.nombre,
  correo: f.correo,
  // Una cuenta ciudadana nunca queda pendiente de activacion: solo activa o suspendida.
  estado: f.estado === 'suspendido' ? 'suspendido' : 'activo',
  creadaEn: f.creada_en,
});

/** Consolidacion 11: cuentas del panel del administrador. Solo tablas de Identidad. */
export class PrismaAdministracionCuentasAdapter implements AdministracionCuentasPort {
  constructor(private readonly prisma: PrismaClient) {}

  private async ejecutar<T>(fn: () => Promise<T>): Promise<T> {
    try {
      return await fn();
    } catch (error) {
      throw new ServicioNoDisponibleError(error);
    }
  }

  nombresInstitucionales(ids: readonly string[]): Promise<ReadonlyMap<string, string>> {
    return this.ejecutar(async () => {
      const filas = await this.prisma.usuario.findMany({
        where: { id: { in: [...ids] }, rol: { in: ['operador', 'administrador'] } },
        select: { id: true, nombre: true },
      });
      return new Map(filas.map((f) => [f.id, f.nombre]));
    });
  }

  buscarCiudadano(correoNormalizado: string): Promise<CuentaCiudadanaVista | null> {
    return this.ejecutar(async () => {
      const filas = await this.prisma.$queryRaw<FilaCuenta[]>`
        SELECT id::text, nombre, correo_normalizado AS correo, estado::text, created_at AS creada_en
          FROM usuarios WHERE correo_normalizado = ${correoNormalizado} AND rol = 'ciudadano'`;
      return filas[0] ? vista(filas[0]) : null;
    });
  }

  historialEstado(usuarioId: string): Promise<CambioEstadoCuenta[]> {
    return this.ejecutar(async () => {
      const filas = await this.prisma.historialEstadoCuenta.findMany({
        where: { usuarioId },
        orderBy: [{ creadoEn: 'desc' }, { id: 'desc' }],
        take: 50,
      });
      return filas.map((f) => ({
        estadoAnterior: f.estadoAnterior === 'suspendido' ? 'suspendido' : 'activo',
        estadoNuevo: f.estadoNuevo === 'suspendido' ? 'suspendido' : 'activo',
        motivo: f.motivo,
        actorUsuarioId: f.actorUsuarioId,
        creadoEn: f.creadoEn,
      }));
    });
  }

  cambiarEstadoCiudadano(
    usuarioId: string,
    estado: EstadoCuentaCiudadana,
    motivo: string,
    actorUsuarioId: string,
    ahora: Date,
  ): Promise<ResultadoCambioEstado> {
    return this.ejecutar(() =>
      this.prisma.$transaction(async (tx) => {
        const filas = await tx.$queryRaw<FilaCuenta[]>`
          SELECT id::text, nombre, correo_normalizado AS correo, estado::text, created_at AS creada_en
            FROM usuarios WHERE id = ${usuarioId}::uuid AND rol = 'ciudadano' FOR UPDATE`;
        const actual = filas[0];
        if (!actual) return { tipo: 'no_encontrada' } as const;
        if (actual.estado === estado) return { tipo: 'sin_cambios' } as const;
        await tx.$executeRaw`
          UPDATE usuarios SET estado = ${estado}::"EstadoUsuario", updated_at = ${ahora}::timestamptz
           WHERE id = ${usuarioId}::uuid`;
        if (estado === 'suspendido') {
          // Los tokens push de estas sesiones dejan de usarse: la entrega solo usa sesiones vigentes.
          await tx.$executeRaw`
            UPDATE sesiones SET revoked_at = ${ahora}::timestamptz
             WHERE usuario_id = ${usuarioId}::uuid AND revoked_at IS NULL`;
        }
        await tx.$executeRaw`
          INSERT INTO historial_estado_cuentas (usuario_id, estado_anterior, estado_nuevo, motivo, actor_usuario_id)
          VALUES (${usuarioId}::uuid, ${actual.estado}::"EstadoUsuario", ${estado}::"EstadoUsuario", ${motivo}, ${actorUsuarioId}::uuid)`;
        return { tipo: 'cambiada', cuenta: vista({ ...actual, estado }) } as const;
      }),
    );
  }

  crearAdministradorPendiente(
    nombre: string,
    correoNormalizado: string,
    invitar: (usuarioId: string, tx: ContextoTransaccional) => Promise<unknown>,
  ): Promise<string | null> {
    return this.ejecutar(() =>
      this.prisma.$transaction(async (tx) => {
        // ON CONFLICT: el correo duplicado no aparece en el log de PostgreSQL (como el registro).
        const filas = await tx.$queryRaw<{ id: string }[]>`
          INSERT INTO usuarios (nombre, correo_normalizado, password_hash, rol, estado, updated_at)
          VALUES (${nombre}, ${correoNormalizado}, NULL, 'administrador', 'pendiente_activacion', now())
          ON CONFLICT (correo_normalizado) DO NOTHING
          RETURNING id::text`;
        const id = filas[0]?.id;
        if (id === undefined) return null;
        await invitar(id, tx);
        return id;
      }),
    );
  }
}
