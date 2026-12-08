import type { AccionHistorial, EntradaHistorialPanel } from '../../api/cliente';
import type { NombreIcono } from '../../componentes/iconos';

/** Nombre de cada tipo de acción del historial de incidentes (Historial e Inicio del operador). */
export const ACCIONES: Record<AccionHistorial, string> = {
  asumir: 'Tomar o asignar caso',
  transicion: 'Cambio de estado',
  verificacion: 'Verificación',
  liberar: 'Liberar asignación',
  reasignar: 'Reasignar',
  vincular: 'Vincular duplicado',
  prioridad: 'Prioridad',
  publicar: 'Publicar',
  retirar: 'Retirar publicación',
  reservar: 'Reserva',
  categoria: 'Corrección de categoría',
};

/** Icono de cada tipo de acción (decorativo: la acción siempre va escrita). */
export const ICONO_ACCION: Record<AccionHistorial, NombreIcono> = {
  asumir: 'usuario',
  transicion: 'actualizar',
  verificacion: 'exito',
  liberar: 'salir',
  reasignar: 'usuarios',
  vincular: 'enlace',
  prioridad: 'aviso',
  publicar: 'ojo',
  retirar: 'ojo-tachado',
  reservar: 'candado',
  categoria: 'capas',
};

/** Autor cuando la entrada no trae nombre. */
export const ACTOR: Record<EntradaHistorialPanel['actorTipo'], string> = {
  operador: 'Operador',
  administrador: 'Administración',
  sistema: 'Sistema',
};
