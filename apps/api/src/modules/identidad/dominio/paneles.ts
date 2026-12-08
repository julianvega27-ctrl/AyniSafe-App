import type { RolInstitucional } from './usuario';

export interface SeccionPanel {
  readonly id: string;
  readonly titulo: string;
  /** Falso mientras la capacidad no exista: la web la declara «aun no disponible». */
  readonly disponible: boolean;
}

/**
 * Secciones de cada panel segun la guia de UI (2.3). Disponibles: organizacion del administrador
 * (P3.2: Instituciones y sedes, Operadores y Coberturas), Inicio del administrador limitado al bloque de
 * enrutamiento pendiente, la bandeja Incidentes del operador (P4.2) y su Mapa operativo (P7). P8: Inicio con
 * el resumen calculado de cada rol e Historial de acciones sobre incidentes. Cambio 9: Indicadores de
 * ambos roles, con cifras calculadas y umbral de cinco; no hay tableros de metricas de ejemplo.
 * panel-admin-reportes-periodo: Informes de ambos roles e Incidentes del administrador (lista de metadatos).
 * Consolidacion 11: Categorias, Reglas, Contactos (sustituye a Contenido y contactos) y la seccion nueva Cuentas (RF22-RF25, RF36).
 */
const SECCIONES: Readonly<Record<RolInstitucional, readonly SeccionPanel[]>> = {
  operador: [
    { id: 'inicio', titulo: 'Inicio', disponible: true },
    { id: 'incidentes', titulo: 'Incidentes', disponible: true },
    { id: 'mapa', titulo: 'Mapa', disponible: true },
    { id: 'indicadores', titulo: 'Indicadores', disponible: true },
    { id: 'informes', titulo: 'Informes', disponible: true },
    { id: 'historial', titulo: 'Historial', disponible: true },
  ],
  administrador: [
    // Decision del 07/12/2026: Inicio e Indicadores se unen en «Dashboard» (misma ruta raiz del rol).
    { id: 'inicio', titulo: 'Dashboard', disponible: true },
    { id: 'incidentes', titulo: 'Incidentes', disponible: true },
    { id: 'instituciones-sedes', titulo: 'Instituciones y sedes', disponible: true },
    { id: 'operadores', titulo: 'Operadores', disponible: true },
    { id: 'coberturas', titulo: 'Coberturas', disponible: true },
    { id: 'categorias', titulo: 'Categorías', disponible: true },
    { id: 'reglas', titulo: 'Reglas', disponible: true },
    { id: 'contactos', titulo: 'Contactos', disponible: true },
    { id: 'cuentas', titulo: 'Cuentas', disponible: true },
    { id: 'informes', titulo: 'Informes', disponible: true },
    { id: 'historial', titulo: 'Historial', disponible: true },
  ],
};

export function seccionesDelPanel(rol: RolInstitucional): readonly SeccionPanel[] {
  return SECCIONES[rol];
}
