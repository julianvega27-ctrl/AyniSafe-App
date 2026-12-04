-- Cambio restablecimiento-contrasena-operador: el administrador envia a un operador activo un enlace para
-- restablecer su contrasena. La auditoria de organizacion admite la accion y guarda su motivo, solo en ella.
ALTER TABLE historial_organizacion ADD COLUMN motivo TEXT;
ALTER TABLE historial_organizacion DROP CONSTRAINT historial_organizacion_accion_check;
ALTER TABLE historial_organizacion ADD CONSTRAINT historial_organizacion_accion_check CHECK (accion IN (
  'institucion_actualizada', 'sede_creada', 'sede_actualizada', 'cobertura_reemplazada',
  'competencias_reemplazadas', 'sede_habilitada', 'sede_deshabilitada', 'operador_agregado',
  'operador_suspendido', 'operador_reactivado', 'invitacion_reenviada', 'restablecimiento_enviado'));
ALTER TABLE historial_organizacion ADD CONSTRAINT historial_organizacion_motivo_check CHECK (
  CASE WHEN accion = 'restablecimiento_enviado'
       THEN motivo IS NOT NULL AND char_length(motivo) BETWEEN 10 AND 500
       ELSE motivo IS NULL END);
