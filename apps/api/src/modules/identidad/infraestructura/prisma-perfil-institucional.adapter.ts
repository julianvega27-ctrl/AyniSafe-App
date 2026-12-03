import type {
  CambioContrasenaDatos,
  PerfilInstitucionalDatos,
  PerfilInstitucionalPort,
  ResultadoConfirmacionCorreo,
  ResultadoSolicitudCorreo,
  SolicitudCorreoDatos,
} from '../aplicacion/puertos/perfil-institucional.port';
import { ServicioNoDisponibleError } from '../dominio/errores';
import { clasificarToken } from '../dominio/token-cuenta';
import type { RolInstitucional } from '../dominio/usuario';
import type { PrismaClient } from './prisma-cliente';

interface FilaPerfil {
  id: string;
  nombre: string;
  correo: string;
  correoVerificadoEn: Date | null;
  rol: string;
}

const aPerfil = (f: FilaPerfil): PerfilInstitucionalDatos => ({
  id: f.id,
  nombre: f.nombre,
  correo: f.correo,
  correoVerificadoEn: f.correoVerificadoEn,
  rol: f.rol as RolInstitucional,
});

/** Revierte la transaccion devolviendo un resultado en lugar de un error. */
class Revertir extends Error {
  constructor(readonly resultado: ResultadoConfirmacionCorreo) {
    super('revertir');
  }
}

export class PrismaPerfilInstitucionalAdapter implements PerfilInstitucionalPort {
  constructor(private readonly prisma: PrismaClient) {}

  async obtener(usuarioId: string): Promise<PerfilInstitucionalDatos | null> {
    try {
      const filas = await this.prisma.$queryRaw<FilaPerfil[]>`
        SELECT id, nombre, correo_normalizado AS correo, correo_verificado_en AS "correoVerificadoEn", rol::text AS rol
          FROM usuarios
         WHERE id = ${usuarioId}::uuid AND rol IN ('operador', 'administrador') AND estado = 'activo'`;
      return filas[0] ? aPerfil(filas[0]) : null;
    } catch (error) {
      throw new ServicioNoDisponibleError(error);
    }
  }

  async hayCambioCorreoPendiente(usuarioId: string, ahora: Date): Promise<boolean> {
    try {
      const filas = await this.prisma.$queryRaw<{ n: number }[]>`
        SELECT 1 AS n FROM cambios_correo_pendientes p
          JOIN tokens_cuenta t ON t.token_hash = p.token_hash
         WHERE p.usuario_id = ${usuarioId}::uuid AND t.used_at IS NULL AND t.invalidado_at IS NULL
           AND t.expires_at > ${ahora}::timestamptz`;
      return filas.length > 0;
    } catch (error) {
      throw new ServicioNoDisponibleError(error);
    }
  }

  async actualizarNombre(usuarioId: string, nombre: string, ahora: Date): Promise<PerfilInstitucionalDatos | null> {
    try {
      const filas = await this.prisma.$queryRaw<FilaPerfil[]>`
        UPDATE usuarios SET nombre = ${nombre}, updated_at = ${ahora}::timestamptz
         WHERE id = ${usuarioId}::uuid AND rol IN ('operador', 'administrador') AND estado = 'activo'
        RETURNING id, nombre, correo_normalizado AS correo, correo_verificado_en AS "correoVerificadoEn", rol::text AS rol`;
      return filas[0] ? aPerfil(filas[0]) : null;
    } catch (error) {
      throw new ServicioNoDisponibleError(error);
    }
  }

  async cambiarContrasena(d: CambioContrasenaDatos): Promise<void> {
    try {
      await this.prisma.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT id FROM usuarios WHERE id = ${d.usuarioId}::uuid FOR UPDATE`;
        await tx.$executeRaw`
          UPDATE usuarios SET password_hash = ${d.nuevoPasswordHash}, updated_at = ${d.ahora}::timestamptz
           WHERE id = ${d.usuarioId}::uuid`;
        await tx.$executeRaw`
          UPDATE sesiones SET revoked_at = ${d.ahora}::timestamptz
           WHERE usuario_id = ${d.usuarioId}::uuid AND revoked_at IS NULL AND token_hash <> ${d.sesionActualHash}`;
        // Un enlace de recuperacion o cambio de correo emitido antes ya no debe sobrevivir al cambio.
        await tx.$executeRaw`
          UPDATE tokens_cuenta SET invalidado_at = ${d.ahora}::timestamptz
           WHERE usuario_id = ${d.usuarioId}::uuid AND used_at IS NULL AND invalidado_at IS NULL`;
        await tx.$executeRaw`DELETE FROM cambios_correo_pendientes WHERE usuario_id = ${d.usuarioId}::uuid`;
      });
    } catch (error) {
      throw new ServicioNoDisponibleError(error);
    }
  }

  async solicitarCambioCorreo(d: SolicitudCorreoDatos): Promise<ResultadoSolicitudCorreo> {
    try {
      return await this.prisma.$transaction(async (tx): Promise<ResultadoSolicitudCorreo> => {
        await tx.$queryRaw`SELECT id FROM usuarios WHERE id = ${d.usuarioId}::uuid FOR UPDATE`;
        const ocupado = await tx.$queryRaw<{ id: string }[]>`
          SELECT id FROM usuarios WHERE correo_normalizado = ${d.correoNuevoNormalizado}`;
        if (ocupado.length > 0) return 'correo_ocupado';
        await tx.$executeRaw`
          UPDATE tokens_cuenta SET invalidado_at = ${d.createdAt}::timestamptz
           WHERE usuario_id = ${d.usuarioId}::uuid AND proposito = 'cambio_correo'::"PropositoToken"
             AND used_at IS NULL AND invalidado_at IS NULL`;
        await tx.$executeRaw`DELETE FROM cambios_correo_pendientes WHERE usuario_id = ${d.usuarioId}::uuid`;
        await tx.$executeRaw`
          INSERT INTO tokens_cuenta (usuario_id, proposito, token_hash, created_at, expires_at)
          VALUES (${d.usuarioId}::uuid, 'cambio_correo'::"PropositoToken", ${d.tokenHash},
                  ${d.createdAt}::timestamptz, ${d.expiresAt}::timestamptz)`;
        await tx.$executeRaw`
          INSERT INTO cambios_correo_pendientes (usuario_id, correo_nuevo_normalizado, token_hash, created_at, expires_at)
          VALUES (${d.usuarioId}::uuid, ${d.correoNuevoNormalizado}, ${d.tokenHash},
                  ${d.createdAt}::timestamptz, ${d.expiresAt}::timestamptz)`;
        return 'registrada';
      });
    } catch (error) {
      throw new ServicioNoDisponibleError(error);
    }
  }

  async confirmarCambioCorreo(tokenHash: string, ahora: Date): Promise<ResultadoConfirmacionCorreo> {
    try {
      return await this.prisma.$transaction(async (tx): Promise<ResultadoConfirmacionCorreo> => {
        const filas = await tx.$queryRaw<
          { proposito: string; usuarioId: string; expiresAt: Date; usedAt: Date | null; invalidadoAt: Date | null }[]
        >`
          SELECT proposito::text AS proposito, usuario_id AS "usuarioId", expires_at AS "expiresAt",
                 used_at AS "usedAt", invalidado_at AS "invalidadoAt"
            FROM tokens_cuenta WHERE token_hash = ${tokenHash}`;
        const fila = filas[0];
        if (!fila || fila.proposito !== 'cambio_correo') return { resultado: 'invalido' };

        // Serializa los consumos simultaneos de los tokens de esta cuenta.
        const cuentas = await tx.$queryRaw<{ correo: string; rol: string; estado: string }[]>`
          SELECT correo_normalizado AS correo, rol::text AS rol, estado::text AS estado
            FROM usuarios WHERE id = ${fila.usuarioId}::uuid FOR UPDATE`;
        const cuenta = cuentas[0];
        if (!cuenta || cuenta.estado !== 'activo' || (cuenta.rol !== 'operador' && cuenta.rol !== 'administrador')) {
          return { resultado: 'invalido' };
        }

        const marcados = await tx.$queryRaw<{ id: string }[]>`
          UPDATE tokens_cuenta SET used_at = ${ahora}::timestamptz
           WHERE token_hash = ${tokenHash} AND used_at IS NULL AND invalidado_at IS NULL
             AND expires_at > ${ahora}::timestamptz
          RETURNING id`;
        if (marcados.length === 0) {
          const estado = clasificarToken(fila, ahora);
          return { resultado: estado === 'vigente' ? 'usado' : estado };
        }

        const pendientes = await tx.$queryRaw<{ correo: string }[]>`
          SELECT correo_nuevo_normalizado AS correo FROM cambios_correo_pendientes
           WHERE usuario_id = ${fila.usuarioId}::uuid AND token_hash = ${tokenHash}`;
        const pendiente = pendientes[0];
        if (!pendiente) throw new Revertir({ resultado: 'invalido' });

        // La colision se resuelve aqui, con el bloqueo tomado; la restriccion unica es la ultima autoridad.
        const ocupado = await tx.$queryRaw<{ id: string }[]>`
          SELECT id FROM usuarios WHERE correo_normalizado = ${pendiente.correo}`;
        if (ocupado.length > 0) throw new Revertir({ resultado: 'correo_ocupado' });

        await tx.$executeRaw`
          UPDATE usuarios SET correo_normalizado = ${pendiente.correo},
                 correo_verificado_en = ${ahora}::timestamptz, updated_at = ${ahora}::timestamptz
           WHERE id = ${fila.usuarioId}::uuid`;
        await tx.$executeRaw`DELETE FROM cambios_correo_pendientes WHERE usuario_id = ${fila.usuarioId}::uuid`;
        await tx.$executeRaw`
          UPDATE tokens_cuenta SET invalidado_at = ${ahora}::timestamptz
           WHERE usuario_id = ${fila.usuarioId}::uuid AND proposito = 'cambio_correo'::"PropositoToken"
             AND used_at IS NULL AND invalidado_at IS NULL`;
        return { resultado: 'confirmado', correoAnterior: cuenta.correo };
      });
    } catch (error) {
      if (error instanceof Revertir) return error.resultado;
      if (typeof error === 'object' && error !== null && (error as { code?: unknown }).code === 'P2002') {
        return { resultado: 'correo_ocupado' };
      }
      throw new ServicioNoDisponibleError(error);
    }
  }
}
