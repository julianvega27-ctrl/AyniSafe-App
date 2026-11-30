-- Consolidacion 11 (RF22-RF25, RF36): panel del administrador. Una tabla de historial o de versiones por
-- modulo (design.md D1); ninguna tabla nueva referencia tablas de otro modulo.

-- Reportes: historial de activacion y desactivacion de categorias. Nunca se edita ni se borra.
CREATE TABLE historial_categorias (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  categoria_id     TEXT NOT NULL REFERENCES categorias (id) ON DELETE RESTRICT,
  activa           BOOLEAN NOT NULL,
  motivo           TEXT NOT NULL CHECK (char_length(motivo) BETWEEN 10 AND 500),
  actor_usuario_id UUID NOT NULL,
  creado_en        TIMESTAMPTZ(3) NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX historial_categorias_orden ON historial_categorias (creado_en DESC, id DESC);

-- Alertas: radio de cercania y antiguedad maxima para alertar (documento 11 §6). La vigente es la mas reciente.
CREATE TABLE parametros_alertas (
  version          TEXT PRIMARY KEY CHECK (version ~ '^[a-z0-9.-]{1,40}$'),
  radio_m          INTEGER NOT NULL CHECK (radio_m BETWEEN 100 AND 10000),
  antiguedad_h     INTEGER NOT NULL CHECK (antiguedad_h BETWEEN 1 AND 24),
  vigente_desde    TIMESTAMPTZ(3) NOT NULL UNIQUE,
  motivo           TEXT NOT NULL CHECK (char_length(motivo) BETWEEN 10 AND 500),
  actor_usuario_id UUID
);
INSERT INTO parametros_alertas (version, radio_m, antiguedad_h, vigente_desde, motivo)
VALUES ('alertas-v1', 1000, 24, '2026-11-28T00:00:00Z', 'Valor inicial del documento 11 §6');

-- Analisis: limites del administrador para los parametros de duplicados (decision del 29/11/2026).
-- NOT VALID: no se revalidan filas existentes; la version inicial (300 m, 120 min) cumple de todas formas.
ALTER TABLE parametros_duplicados DROP CONSTRAINT parametros_duplicados_distancia_m_check;
ALTER TABLE parametros_duplicados DROP CONSTRAINT parametros_duplicados_ventana_min_check;
ALTER TABLE parametros_duplicados
  ADD CONSTRAINT parametros_duplicados_distancia_m_check CHECK (distancia_m BETWEEN 100 AND 1000) NOT VALID;
ALTER TABLE parametros_duplicados
  ADD CONSTRAINT parametros_duplicados_ventana_min_check CHECK (ventana_min BETWEEN 30 AND 360) NOT VALID;

-- Consultas: contactos de emergencia que gestiona el administrador (RF25, RF36). Se publican al guardar,
-- sin motivo; no se borran, se desactivan. Distrito nulo = todo el piloto.
CREATE TABLE contactos_emergencia (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  institucion      TEXT NOT NULL CHECK (institucion IN ('pnp', 'bomberos', 'samu', 'serenazgo', 'otra')),
  nombre           TEXT NOT NULL CHECK (char_length(nombre) BETWEEN 3 AND 80),
  numero           TEXT NOT NULL CHECK (numero ~ '^\+?[0-9]{3,15}$'),
  distrito_id      TEXT CHECK (distrito_id IS NULL OR distrito_id ~ '^DIS-[0-9]{2}$'),
  fuente           TEXT NOT NULL CHECK (char_length(fuente) BETWEEN 3 AND 200),
  verificado_en    DATE NOT NULL,
  activo           BOOLEAN NOT NULL DEFAULT TRUE,
  actor_usuario_id UUID NOT NULL,
  creado_en        TIMESTAMPTZ(3) NOT NULL DEFAULT clock_timestamp(),
  actualizado_en   TIMESTAMPTZ(3) NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX contactos_emergencia_activos ON contactos_emergencia (distrito_id) WHERE activo;

CREATE TABLE historial_contactos (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  contacto_id      UUID NOT NULL REFERENCES contactos_emergencia (id) ON DELETE RESTRICT,
  accion           TEXT NOT NULL CHECK (accion IN ('crear', 'editar', 'desactivar', 'reactivar')),
  actor_usuario_id UUID NOT NULL,
  creado_en        TIMESTAMPTZ(3) NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX historial_contactos_orden ON historial_contactos (creado_en DESC, id DESC);

-- Identidad: historial de suspension y reactivacion de cuentas ciudadanas.
CREATE TABLE historial_estado_cuentas (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  usuario_id       UUID NOT NULL REFERENCES usuarios (id) ON DELETE CASCADE,
  estado_anterior  "EstadoUsuario" NOT NULL,
  estado_nuevo     "EstadoUsuario" NOT NULL,
  motivo           TEXT NOT NULL CHECK (char_length(motivo) BETWEEN 10 AND 500),
  actor_usuario_id UUID NOT NULL,
  creado_en        TIMESTAMPTZ(3) NOT NULL DEFAULT clock_timestamp(),
  CONSTRAINT historial_estado_cuentas_cambia CHECK (estado_anterior <> estado_nuevo)
);
CREATE INDEX historial_estado_cuentas_usuario ON historial_estado_cuentas (usuario_id, creado_en DESC);
