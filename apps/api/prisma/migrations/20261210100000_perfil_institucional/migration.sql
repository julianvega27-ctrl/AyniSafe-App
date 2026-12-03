-- Cambio panel-web-cuenta-historial (tareas 2.1): verificacion del correo de las cuentas institucionales y
-- cambio de correo con enlace de un solo uso.
--
-- 1. Nuevo proposito de token. El valor no se usa en esta migracion (PostgreSQL exige confirmar antes).
ALTER TYPE "PropositoToken" ADD VALUE IF NOT EXISTS 'cambio_correo';

-- 2. Fecha de verificacion del correo. Nula = no verificado. Solo se exige a cuentas institucionales.
ALTER TABLE usuarios ADD COLUMN correo_verificado_en TIMESTAMPTZ(3);

-- Las cuentas institucionales que ya se activaron demostraron controlar su correo al activarlas: se
-- rellena con la fecha en que consumieron la invitacion o, si no hay (administrador aprovisionado), con
-- la fecha de creacion. Las pendientes de activacion quedan sin verificar hasta activarse.
UPDATE usuarios u
   SET correo_verificado_en = COALESCE(
         (SELECT max(t.used_at) FROM tokens_cuenta t
           WHERE t.usuario_id = u.id AND t.proposito = 'activacion' AND t.used_at IS NOT NULL),
         u.created_at)
 WHERE u.rol IN ('operador', 'administrador') AND u.password_hash IS NOT NULL;

-- 3. Cambio de correo pendiente: uno por usuario (clave primaria), con el correo ya normalizado. El token
-- vive en tokens_cuenta (solo su huella); aqui se enlaza por esa huella.
CREATE TABLE cambios_correo_pendientes (
  usuario_id UUID PRIMARY KEY REFERENCES usuarios (id) ON DELETE CASCADE,
  correo_nuevo_normalizado TEXT NOT NULL,
  token_hash TEXT NOT NULL UNIQUE,
  created_at TIMESTAMPTZ(3) NOT NULL,
  expires_at TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT cambios_correo_normalizado_chk CHECK (
    correo_nuevo_normalizado = lower(btrim(correo_nuevo_normalizado)) AND char_length(correo_nuevo_normalizado) BETWEEN 3 AND 254
  )
);
