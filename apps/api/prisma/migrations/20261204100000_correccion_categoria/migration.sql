-- Consolidacion 4 (RF11, RF40): correccion de categoria por el responsable de la principal.

-- Participaciones: una sede puede perder la competencia sin borrarse (documento 09, paso 8).
ALTER TABLE participaciones_incidente
  ADD COLUMN retirada_en TIMESTAMPTZ(3),
  ADD COLUMN causa_retiro TEXT CHECK (causa_retiro IN ('reclasificacion'));
ALTER TABLE participaciones_incidente ADD CONSTRAINT participaciones_retiro_coherente
  CHECK ((retirada_en IS NULL) = (causa_retiro IS NULL));
ALTER TABLE participaciones_incidente DROP CONSTRAINT participaciones_incidente_origen_check;
ALTER TABLE participaciones_incidente ADD CONSTRAINT participaciones_incidente_origen_check
  CHECK (origen IN ('regla', 'designacion', 'reevaluacion', 'condicion_medica', 'reclasificacion'));

-- Historial: accion «categoria» con valor anterior, nuevo y motivo.
ALTER TABLE historial_incidente DROP CONSTRAINT historial_incidente_accion_check;
ALTER TABLE historial_incidente ADD CONSTRAINT historial_incidente_accion_check
  CHECK (accion IN ('asumir', 'transicion', 'verificacion', 'liberar', 'reasignar', 'vincular', 'prioridad',
                    'publicar', 'retirar', 'reservar', 'categoria'));
ALTER TABLE historial_incidente ADD CONSTRAINT historial_categoria
  CHECK (accion <> 'categoria' OR (valor_anterior IS NOT NULL AND valor_nuevo IS NOT NULL AND motivo IS NOT NULL));

-- Auditoria del enrutamiento: origen «reclasificacion» sin version de evaluacion.
ALTER TABLE cambios_enrutamiento ALTER COLUMN version_evaluacion DROP NOT NULL;
ALTER TABLE cambios_enrutamiento DROP CONSTRAINT cambios_enrutamiento_origen_check;
ALTER TABLE cambios_enrutamiento ADD CONSTRAINT cambios_enrutamiento_origen_check
  CHECK (origen IN ('condicion_medica', 'reclasificacion'));
ALTER TABLE cambios_enrutamiento ADD CONSTRAINT cambios_enrutamiento_version_coherente
  CHECK ((origen = 'condicion_medica') = (version_evaluacion IS NOT NULL));
