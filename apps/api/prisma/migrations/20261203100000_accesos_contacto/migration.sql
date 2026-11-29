-- Consolidacion (cambio consolidacion-telefono-contacto, documento 11 §1): auditoria de cada entrega
-- del telefono de contacto al responsable de la principal. Migracion aditiva; no toca tablas
-- existentes. No hay columna para el numero: la auditoria no puede contenerlo.
CREATE TABLE accesos_contacto (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  incidente_id UUID NOT NULL REFERENCES envios_incidente(incidente_id) ON DELETE RESTRICT,
  usuario_id UUID NOT NULL REFERENCES usuarios(id) ON DELETE RESTRICT,
  modalidad TEXT NOT NULL CHECK (modalidad IN ('invitado', 'cuenta')),
  accedido_en TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX accesos_contacto_incidente ON accesos_contacto (incidente_id, accedido_en);
