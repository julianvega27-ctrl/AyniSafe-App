-- Consolidacion 10 (RF53, EQ-17, documento 11 §7): conservacion por plazos. Ver design.md D3, D5 y el
-- Migration Plan del cambio consolidacion-conservacion.

-- Plataforma: una tarea por incidente y plazo vencido. Sin clave foranea: sobrevive al borrado del incidente.
CREATE TABLE tareas_conservacion (
  id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  incidente_id       UUID NOT NULL,
  plazo              TEXT NOT NULL CHECK (plazo IN ('analisis', 'sanitario', 'fotos', 'descartado', 'expediente')),
  estado             TEXT NOT NULL DEFAULT 'pendiente' CHECK (estado IN ('pendiente', 'en_proceso', 'completada')),
  pasos_completados  TEXT[] NOT NULL DEFAULT '{}',
  intentos           INTEGER NOT NULL DEFAULT 0 CHECK (intentos >= 0),
  proximo_intento_en TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  bloqueado_hasta    TIMESTAMPTZ(3),
  ultimo_error       TEXT CHECK (ultimo_error IS NULL OR char_length(ultimo_error) <= 200),
  creada_en          TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  completada_en      TIMESTAMPTZ(3),
  CONSTRAINT tareas_conservacion_unica UNIQUE (incidente_id, plazo),
  CONSTRAINT tareas_conservacion_bloqueo_chk CHECK ((estado = 'en_proceso') = (bloqueado_hasta IS NOT NULL)),
  CONSTRAINT tareas_conservacion_completada_chk CHECK ((estado = 'completada') = (completada_en IS NOT NULL))
);
CREATE INDEX tareas_conservacion_pendientes ON tareas_conservacion (proximo_intento_en) WHERE estado <> 'completada';

-- Reportes: el envio de un descarte vencido se vacia en lugar de borrarse (D5). Se conservan categoria,
-- territorio, ocurrencia, recepcion y autor; desaparecen narrativa, coordenadas, telefono, codigo y respuestas.
ALTER TABLE envios_incidente ADD COLUMN contenido_eliminado_en TIMESTAMPTZ(3);
ALTER TABLE envios_incidente ALTER COLUMN descripcion DROP NOT NULL;
ALTER TABLE envios_incidente ALTER COLUMN latitud DROP NOT NULL;
ALTER TABLE envios_incidente ALTER COLUMN longitud DROP NOT NULL;
ALTER TABLE envios_incidente ADD CONSTRAINT envios_incidente_vaciado_chk CHECK (
  (contenido_eliminado_en IS NULL) = (descripcion IS NOT NULL AND latitud IS NOT NULL AND longitud IS NOT NULL)
);
ALTER TABLE envios_incidente DROP CONSTRAINT envios_incidente_modalidad_chk;
ALTER TABLE envios_incidente ADD CONSTRAINT envios_incidente_modalidad_chk CHECK (
  (modalidad = 'cuenta' AND autor_usuario_id IS NOT NULL AND telefono_contacto IS NULL
    AND codigo_huella IS NULL AND codigo_emitido_en IS NULL)
  OR (modalidad = 'invitado' AND autor_usuario_id IS NULL AND telefono_contacto IS NOT NULL
    AND codigo_huella IS NOT NULL AND codigo_emitido_en IS NOT NULL)
  -- Vaciado por plazo: el invitado pierde telefono y codigo; la cuenta conserva su autor.
  OR (contenido_eliminado_en IS NOT NULL AND telefono_contacto IS NULL AND codigo_huella IS NULL
    AND codigo_emitido_en IS NULL AND (modalidad = 'cuenta') = (autor_usuario_id IS NOT NULL))
);

-- Reportes: la auditoria de lecturas sanitarias sobrevive al borrado de la evaluacion a los 30 dias.
ALTER TABLE accesos_evaluacion DROP CONSTRAINT accesos_evaluacion_incidente_id_fkey;

-- Operaciones: busqueda de vencimientos por fecha de cierre.
CREATE INDEX incidentes_cerrado_en ON incidentes (cerrado_en) WHERE cerrado_en IS NOT NULL;
