-- panel-admin-reportes-periodo, tarea 5.6: un informe mensual de mas de 2 000 incidentes se guarda en partes.
-- Los informes ya guardados quedan como parte 1 de 1. Todas las partes de un mes se insertan en una transaccion.
ALTER TABLE informes_sede
  ADD COLUMN parte  SMALLINT NOT NULL DEFAULT 1,
  ADD COLUMN partes SMALLINT NOT NULL DEFAULT 1,
  ADD CONSTRAINT informes_sede_parte_valida CHECK (parte >= 1 AND parte <= partes);
ALTER TABLE informes_sede DROP CONSTRAINT informes_sede_unico;
ALTER TABLE informes_sede ADD CONSTRAINT informes_sede_unico UNIQUE (sede_id, periodo, parte);
