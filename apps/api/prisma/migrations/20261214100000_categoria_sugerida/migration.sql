-- asistente-redaccion-reporte (RF62): categoria de la sugerencia aplicada, solo para medir la precision.
-- Nullable y sin relleno; sigue el plazo de la categoria del envio (documento 11 SS7).
ALTER TABLE "envios_incidente" ADD COLUMN "categoria_sugerida" TEXT;
