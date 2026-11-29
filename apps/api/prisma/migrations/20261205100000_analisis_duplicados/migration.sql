-- Consolidacion 5 (RF13, HU09, ADR-001): modulo Analisis, sugerencia de posibles duplicados.
-- Tablas propias del modulo: sin claves foraneas hacia tablas de otros modulos.

-- Parametros versionados (documento 11 §4, decision del 29/11/2026). La vigente es la mas reciente.
CREATE TABLE parametros_duplicados (
  version          TEXT PRIMARY KEY CHECK (version ~ '^[a-z0-9.-]{1,40}$'),
  misma_categoria  BOOLEAN NOT NULL CHECK (misma_categoria),
  distancia_m      INTEGER NOT NULL CHECK (distancia_m BETWEEN 50 AND 2000),
  ventana_min      INTEGER NOT NULL CHECK (ventana_min BETWEEN 15 AND 1440),
  vigente_desde    TIMESTAMPTZ(3) NOT NULL UNIQUE,
  motivo           TEXT NOT NULL CHECK (char_length(motivo) BETWEEN 10 AND 500),
  actor_usuario_id UUID
);
INSERT INTO parametros_duplicados (version, misma_categoria, distancia_m, ventana_min, vigente_desde, motivo)
VALUES ('dup-2026-11-29', TRUE, 300, 120, '2026-11-29T00:00:00Z', 'Decisión del responsable del 29/11/2026');

-- Instantanea propia de cada incidente evaluado: categoria vigente, ubicacion y ocurrencia.
CREATE TABLE hechos_analisis (
  incidente_id  UUID PRIMARY KEY,
  categoria_id  TEXT NOT NULL,
  latitud       DOUBLE PRECISION NOT NULL CHECK (latitud BETWEEN -90 AND 90),
  longitud      DOUBLE PRECISION NOT NULL CHECK (longitud BETWEEN -180 AND 180),
  ocurrido_en   TIMESTAMPTZ(3) NOT NULL,
  abierto       BOOLEAN NOT NULL,
  vinculado     BOOLEAN NOT NULL,
  actualizado_en TIMESTAMPTZ(3) NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX hechos_analisis_candidatos ON hechos_analisis (categoria_id, ocurrido_en) WHERE abierto AND NOT vinculado;

-- Una sugerencia por par canonico (menor < mayor). Descartada y confirmada son definitivas.
CREATE TABLE sugerencias_duplicado (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  incidente_menor     UUID NOT NULL,
  incidente_mayor     UUID NOT NULL,
  estado              TEXT NOT NULL DEFAULT 'pendiente'
                      CHECK (estado IN ('pendiente', 'descartada', 'confirmada', 'obsoleta')),
  distancia_m         INTEGER NOT NULL CHECK (distancia_m >= 0),
  diferencia_min      INTEGER NOT NULL CHECK (diferencia_min >= 0),
  version_parametros  TEXT NOT NULL REFERENCES parametros_duplicados (version),
  creada_en           TIMESTAMPTZ(3) NOT NULL DEFAULT clock_timestamp(),
  resuelta_en         TIMESTAMPTZ(3),
  descartada_por      UUID,
  motivo              TEXT CHECK (motivo IS NULL OR char_length(motivo) BETWEEN 10 AND 500),
  CONSTRAINT sugerencias_par_canonico CHECK (incidente_menor < incidente_mayor),
  CONSTRAINT sugerencias_par_unico UNIQUE (incidente_menor, incidente_mayor),
  CONSTRAINT sugerencias_resolucion_coherente CHECK ((estado = 'pendiente') = (resuelta_en IS NULL)),
  CONSTRAINT sugerencias_descarte_coherente
    CHECK ((estado = 'descartada') = (descartada_por IS NOT NULL AND motivo IS NOT NULL))
);
CREATE INDEX sugerencias_pendientes_menor ON sugerencias_duplicado (incidente_menor) WHERE estado = 'pendiente';
CREATE INDEX sugerencias_pendientes_mayor ON sugerencias_duplicado (incidente_mayor) WHERE estado = 'pendiente';
