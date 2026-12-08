-- Segunda version (cambio panel-admin-reportes-periodo; documento 11 §10): informes PDF por sede,
-- auditoria de informes y restituciones del panel. Tablas del modulo Consultas, sin claves foraneas hacia
-- otros modulos: la conservacion las elimina por sus propios plazos (design.md D4 y D6).

-- Informe mensual archivado: uno por sede y mes (primer dia del mes en hora de Lima).
CREATE TABLE informes_sede (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  sede_id       UUID NOT NULL,
  periodo       DATE NOT NULL CHECK (extract(day FROM periodo) = 1),
  origen        TEXT NOT NULL DEFAULT 'automatico' CHECK (origen IN ('automatico')),
  generado_en   TIMESTAMPTZ(3) NOT NULL DEFAULT clock_timestamp(),
  incidentes    INTEGER NOT NULL CHECK (incidentes >= 0),
  bytes         BYTEA NOT NULL,
  sha256        TEXT NOT NULL CHECK (char_length(sha256) = 64),
  tamano        INTEGER NOT NULL CHECK (tamano > 0),
  CONSTRAINT informes_sede_unico UNIQUE (sede_id, periodo)
);
CREATE INDEX informes_sede_periodo ON informes_sede (periodo DESC, sede_id);

-- Auditoria de informes y exportaciones: sin contenido. Sobrevive al informe (sin clave foranea).
CREATE TABLE auditoria_informes (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  accion           TEXT NOT NULL CHECK (accion IN ('generar_mensual', 'descargar_mensual', 'generar_quincenal', 'exportar_indicadores')),
  sede_id          UUID,
  periodo_desde    DATE,
  periodo_hasta    DATE,
  actor_tipo       TEXT NOT NULL CHECK (actor_tipo IN ('operador', 'administrador', 'sistema')),
  actor_usuario_id UUID,
  creado_en        TIMESTAMPTZ(3) NOT NULL DEFAULT clock_timestamp(),
  CONSTRAINT auditoria_informes_actor_chk CHECK ((actor_tipo = 'sistema') = (actor_usuario_id IS NULL)),
  CONSTRAINT auditoria_informes_sede_chk CHECK ((accion = 'exportar_indicadores') = (sede_id IS NULL))
);
CREATE INDEX auditoria_informes_orden ON auditoria_informes (creado_en DESC, id DESC);

-- Restitucion de un incidente archivado al panel de una sede (30 dias, retirable con motivo).
CREATE TABLE restituciones_panel (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  incidente_id      UUID NOT NULL,
  sede_id           UUID NOT NULL,
  motivo            TEXT NOT NULL CHECK (char_length(motivo) BETWEEN 10 AND 500),
  actor_usuario_id  UUID NOT NULL,
  creada_en         TIMESTAMPTZ(3) NOT NULL DEFAULT clock_timestamp(),
  vigente_hasta     TIMESTAMPTZ(3) NOT NULL,
  retirada_en       TIMESTAMPTZ(3),
  motivo_retiro     TEXT CHECK (motivo_retiro IS NULL OR char_length(motivo_retiro) BETWEEN 10 AND 500),
  retirada_por      UUID,
  CONSTRAINT restituciones_panel_retiro_chk CHECK (
    (retirada_en IS NULL) = (motivo_retiro IS NULL) AND (retirada_en IS NULL) = (retirada_por IS NULL)),
  CONSTRAINT restituciones_panel_vigencia_chk CHECK (vigente_hasta > creada_en)
);
CREATE INDEX restituciones_panel_sede ON restituciones_panel (sede_id, incidente_id, vigente_hasta);
-- Una restitucion activa (sin retiro) por incidente y sede; vencer no libera la fila, asi que la unicidad se
-- comprueba en la transaccion y no con un indice parcial dependiente del reloj.
CREATE INDEX restituciones_panel_incidente ON restituciones_panel (incidente_id);

-- Operaciones: la restitucion y su retiro quedan en el historial del incidente.
ALTER TABLE historial_incidente DROP CONSTRAINT historial_incidente_accion_check;
ALTER TABLE historial_incidente ADD CONSTRAINT historial_incidente_accion_check
  CHECK (accion IN ('asumir', 'transicion', 'verificacion', 'liberar', 'reasignar', 'vincular', 'prioridad',
                    'publicar', 'retirar', 'reservar', 'categoria', 'restituir', 'retirar_restitucion'));
