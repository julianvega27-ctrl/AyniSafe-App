-- P8 (modulo Alertas): avisos por usuario y hecho, preferencias de alertas preventivas, ubicacion
-- compartida para cercania y dispositivos push. Migracion aditiva; no toca tablas existentes.
-- Ver openspec/changes/avisos-panel/design.md, decisiones 3 y 4, y documento 11 §6 (precisiones de P8).

-- Aviso persistente. El texto se construye con plantillas a partir de valores enumerados: nunca
-- descripcion, motivo, telefono, codigo, datos sanitarios ni coordenadas.
CREATE TABLE avisos (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  usuario_id UUID NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
  tipo TEXT NOT NULL CHECK (tipo IN (
    'AUTOR_ESTADO', 'AUTOR_VINCULO', 'PREVENTIVA',
    'OPERADOR_CASO_NUEVO', 'OPERADOR_INCORPORACION', 'OPERADOR_ASIGNACION', 'OPERADOR_REASIGNACION', 'OPERADOR_LIBERACION',
    'ADMIN_DESIGNACION', 'ADMIN_REASIGNACION')),
  -- Deduplicacion por usuario y hecho (autor:<evento>, prev:<incidente>, ...).
  clave TEXT NOT NULL CHECK (clave ~ '^[a-z]+:[0-9a-f-]{36}$'),
  incidente_id UUID,
  -- Referencia publica del propio caso: solo en avisos al autor (abre el detalle de Mis reportes).
  referencia TEXT CHECK (referencia IS NULL OR referencia ~ '^INC-[0-9A-Z]{5}-[0-9A-Z]{5}$'),
  distrito_id TEXT,
  titulo TEXT NOT NULL CHECK (char_length(titulo) BETWEEN 1 AND 80),
  mensaje TEXT NOT NULL CHECK (char_length(mensaje) BETWEEN 1 AND 200),
  evento_id UUID NOT NULL,
  creado_en TIMESTAMPTZ(3) NOT NULL DEFAULT clock_timestamp(),
  -- Documento 11 §7: avisos hasta 90 dias.
  vence_en TIMESTAMPTZ(3) NOT NULL,
  leido_en TIMESTAMPTZ(3),
  push_estado TEXT NOT NULL DEFAULT 'pendiente'
    CHECK (push_estado IN ('pendiente', 'enviado', 'omitido', 'sin_dispositivo', 'fallido')),
  CONSTRAINT avisos_clave_unica UNIQUE (usuario_id, clave),
  CONSTRAINT avisos_vence_despues CHECK (vence_en > creado_en),
  CONSTRAINT avisos_preventiva_distrito CHECK (tipo <> 'PREVENTIVA' OR distrito_id IS NOT NULL)
);
CREATE INDEX avisos_usuario_recientes ON avisos (usuario_id, creado_en DESC, id DESC);
CREATE INDEX avisos_usuario_no_leidos ON avisos (usuario_id) WHERE leido_en IS NULL;
CREATE INDEX avisos_vencimiento ON avisos (vence_en);

-- Preferencias del ciudadano. Sin fila: valores iniciales (preventivas desactivadas, seguimiento activo).
CREATE TABLE preferencias_alertas (
  usuario_id UUID PRIMARY KEY REFERENCES usuarios(id) ON DELETE CASCADE,
  preventivas_activas BOOLEAN NOT NULL DEFAULT false,
  distritos TEXT[] NOT NULL DEFAULT '{}' CHECK (cardinality(distritos) <= 5),
  categorias TEXT[] NOT NULL DEFAULT '{}' CHECK (cardinality(categorias) <= 64),
  cercania_activa BOOLEAN NOT NULL DEFAULT false,
  seguimiento_activo BOOLEAN NOT NULL DEFAULT true,
  actualizado_en TIMESTAMPTZ(3) NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX preferencias_distritos ON preferencias_alertas USING GIN (distritos) WHERE preventivas_activas;

-- Ultima ubicacion compartida voluntariamente (una lectura, 24 h). Coordenadas restringidas: solo se
-- usan en el backend para la cercania y nunca se devuelven.
CREATE TABLE ubicaciones_alerta (
  usuario_id UUID PRIMARY KEY REFERENCES usuarios(id) ON DELETE CASCADE,
  latitud DOUBLE PRECISION NOT NULL CHECK (latitud BETWEEN -90 AND 90),
  longitud DOUBLE PRECISION NOT NULL CHECK (longitud BETWEEN -180 AND 180),
  compartida_en TIMESTAMPTZ(3) NOT NULL,
  vence_en TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT ubicaciones_vence_despues CHECK (vence_en > compartida_en)
);
CREATE INDEX ubicaciones_vencimiento ON ubicaciones_alerta (vence_en);

-- Token push del dispositivo, ligado a la sesion: al revocarse o vencer deja de usarse.
CREATE TABLE dispositivos_push (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  usuario_id UUID NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
  sesion_id UUID NOT NULL REFERENCES sesiones(id) ON DELETE CASCADE,
  token TEXT NOT NULL UNIQUE CHECK (char_length(token) BETWEEN 20 AND 4096),
  plataforma TEXT NOT NULL CHECK (plataforma IN ('android', 'ios')),
  creado_en TIMESTAMPTZ(3) NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX dispositivos_usuario ON dispositivos_push (usuario_id);
