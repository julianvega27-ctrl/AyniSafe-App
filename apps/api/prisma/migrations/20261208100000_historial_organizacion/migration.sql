-- Consolidacion 12 (RF17, design.md D3): auditoria de cambios de organizacion en Identidad. Sin claves
-- foraneas: la auditoria no impide ni depende de otros borrados. Solo la conservacion la elimina (12 meses).
CREATE TABLE historial_organizacion (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  accion           TEXT NOT NULL CHECK (accion IN (
                     'institucion_actualizada', 'sede_creada', 'sede_actualizada', 'cobertura_reemplazada',
                     'competencias_reemplazadas', 'sede_habilitada', 'sede_deshabilitada', 'operador_agregado',
                     'operador_suspendido', 'operador_reactivado', 'invitacion_reenviada')),
  institucion_id   TEXT,
  sede_id          UUID,
  operador_id      UUID,
  campos           TEXT[] NOT NULL DEFAULT '{}',
  actor_usuario_id UUID NOT NULL,
  creado_en        TIMESTAMPTZ(3) NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX historial_organizacion_orden ON historial_organizacion (creado_en DESC, id DESC);
