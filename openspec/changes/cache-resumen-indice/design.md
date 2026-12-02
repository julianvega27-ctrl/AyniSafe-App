# Design

## Context

El resumen (`panel.use-case.ts`) y los indicadores (`indicadores.use-case.ts`) calculan conteos de la sede o del área piloto sobre `incidentes`, enrutamientos y asignaciones, y se sirven con `Cache-Control: no-store`. La arquitectura es modular por puertos y adaptadores (`composicion.ts`). El informe `bd-cache.md` identificó la causa del retraso (falta de índice) y concluyó sin Redis; este cambio lo revierte por decisión del responsable. Hay una sola instancia prevista en Render.

## Goals / Non-Goals

**Goals:**
- Quitar la causa de lentitud con el índice y limitar la carga repetida con una caché de servidor.
- Mantener la arquitectura de puertos: ningún caso de uso conoce Redis.

**Non-Goals:**
- Caché de bandeja, mapas o historial (cambian con cada acción y ya responden en decenas de ms).
- Invalidación por eventos de dominio; caché distribuida entre varias instancias con coherencia fuerte.
- Cachear datos personales o respuestas por usuario.

## Decisions

1. **Índice primero, caché después.** Sin el índice la primera consulta seguiría tardando segundos; la caché solo repite resultados. Las dos medidas se miden por separado.
2. **`CachePort` con dos adaptadores.** Redis si hay `REDIS_URL`; memoria en caso contrario. En producción la configuración puede exigir Redis (`CACHE_ADAPTADOR=redis`); por defecto no es obligatorio. Alternativa descartada: Redis obligatorio, porque una caída del servicio de caché no debe impedir arrancar.
3. **TTL corto sin invalidación explícita.** Resumen 30 s e indicadores 60 s (valores iniciales, configurables, a ajustar con la medición). El dato puede tener esa antigüedad máxima y la interfaz muestra la hora de cálculo. Alternativa descartada: invalidar al registrar o cambiar un incidente: acopla la caché a todos los casos de uso y añade fallos sutiles.
4. **Que se guarda y con que clave.** Se guardan el resumen del administrador (`resumen:administrador:piloto`) y los indicadores (`indicadores:<rol>:<sede|piloto>:<dias>`). La clave lleva el rol y el ambito, nunca el identificador del usuario ni datos personales. **El resumen del operador no se guarda** (ajuste hecho al implementar): incluye sus casos «mios» y se consulta justo despues de tomar o soltar un caso, asi que una cifra de hasta 30 s lo desconcertaria; ademas su costo medido es de unas decenas de milisegundos (63 ms de mediana en `bd-cache.md`), sin el problema del administrador.
5. **Una ejecución por clave** (single-flight) en proceso para evitar el efecto de manada tras expirar.
6. **Fail-open:** error o tiempo de espera de Redis (≤ 200 ms) se registra y se calcula directo. Los valores se serializan en JSON con un número de versión del esquema para descartar entradas viejas tras un despliegue.
7. **Cliente Redis:** una librería mantenida para Node, con reconexión limitada y sin comandos bloqueantes. El cierre ordenado se une al apagado existente de `main.ts`.

## Risks / Trade-offs

- Antigüedad de hasta 30–60 s en cifras operativas: se declara y se muestra; el operador puede ver la bandeja en tiempo real.
- Aislar entradas por rol y ámbito es el riesgo de fuga entre usuarios: se cubre con pruebas de aislamiento (dos operadores, dos sedes, administrador). Al no guardar el resumen del operador, los casos «míos» no pueden mezclarse.
- Una instancia de Redis añade un servicio y un coste; con el modo memoria el sistema sigue funcionando.
- Los resultados medidos de la mejora se anotarán solo tras ejecutarse; la tabla de «esperado» no se presenta como resultado.
