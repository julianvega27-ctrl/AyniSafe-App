import { render } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { vi } from 'vitest';
import { App } from '../src/App';
import type { ContenidoPublico, UsuarioInstitucional } from '../src/api/cliente';
import { ProveedorSesion } from '../src/sesion/SesionContexto';

export interface Llamada {
  readonly metodo: string;
  readonly ruta: string;
  readonly cuerpo: unknown;
  readonly init: RequestInit;
}

/** Respuesta falsa: un objeto con estado, cuerpo y cabeceras, o `'red'` para simular que no hay conexion. */
export type Falsa = { estado: number; cuerpo?: unknown; cabeceras?: Record<string, string>; crudo?: BodyInit } | 'red';
export type Manejador = (llamada: Llamada) => Falsa | Promise<Falsa>;

export const json = (estado: number, cuerpo?: unknown, cabeceras: Record<string, string> = {}): Falsa => ({ estado, cuerpo, cabeceras });

/** Sustituye `fetch` por un manejador; registra cada llamada para poder comprobar lo que se envio. */
export function instalarApi(manejador: Manejador): { llamadas: Llamada[] } {
  const llamadas: Llamada[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (entrada: RequestInfo | URL, init: RequestInit = {}) => {
      const llamada: Llamada = {
        metodo: (init.method ?? 'GET').toUpperCase(),
        ruta: String(entrada),
        cuerpo: typeof init.body === 'string' ? (JSON.parse(init.body) as unknown) : undefined,
        init,
      };
      llamadas.push(llamada);
      const f = await manejador(llamada);
      if (f === 'red') throw new TypeError('Failed to fetch');
      // Contenido binario (PDF de informes): se entrega tal cual con sus cabeceras.
      if (f.crudo !== undefined) return new Response(f.crudo, { status: f.estado, headers: { ...f.cabeceras } });
      const sinCuerpo = f.estado === 204 || f.cuerpo === undefined;
      return new Response(sinCuerpo ? null : JSON.stringify(f.cuerpo), {
        status: f.estado,
        headers: { 'Content-Type': 'application/json', ...f.cabeceras },
      });
    }),
  );
  return { llamadas };
}

export const admin: UsuarioInstitucional = { id: '5482bbd9-ef53-4049-a095-19a9d0144eeb', nombre: 'Ana Torres', correo: 'ana@ejemplo.com', rol: 'administrador', correoVerificado: true };
export const operador: UsuarioInstitucional = { id: '6e7a1d55-1c61-4d3a-9d2a-0f4b5d1c2a11', nombre: 'Omar Quispe', correo: 'omar@ejemplo.com', rol: 'operador', correoVerificado: true };

export const contenido = (extra: Partial<ContenidoPublico> = {}): ContenidoPublico => ({
  version: 2,
  app: { estado: 'aprobado', finalidad: 'Finalidad de prueba de AyniSafe.', funcionamiento: 'Funcionamiento de prueba de AyniSafe.' },
  piloto: { estado: 'pendiente' },
  desarrolladores: { estado: 'aprobado', personas: [{ nombre: 'Dev de Prueba', rol: 'Desarrollador' }] },
  contactos: { estado: 'pendiente', items: [] },
  ...extra,
});

export const SECCIONES_ADMIN = [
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
];
export const SECCIONES_OPERADOR = [
  { id: 'inicio', titulo: 'Inicio', disponible: true },
  { id: 'incidentes', titulo: 'Incidentes', disponible: true },
  { id: 'mapa', titulo: 'Mapa', disponible: true },
  { id: 'indicadores', titulo: 'Indicadores', disponible: true },
  { id: 'informes', titulo: 'Informes', disponible: true },
  { id: 'historial', titulo: 'Historial', disponible: true },
];

/** Resumen del doble de la API (P8): ceros y sin recientes salvo que la prueba instale los suyos. */
export const resumenOperadorVacio = {
  rol: 'operador', periodo: { desde: '2026-11-21T00:00:00.000Z', hasta: '2026-11-28T00:00:00.000Z' }, calculadoEn: '2026-11-28T00:00:00.000Z',
  sinTomar: 0, mios: 0, porEstado: { REGISTRADO: 0, EN_REVISION: 0, EN_ATENCION: 0 }, cerrados7d: { ATENDIDO: 0, DESCARTADO: 0 }, recientes: [],
};
export const resumenAdminVacio = {
  rol: 'administrador', periodo: { desde: '2026-11-21T00:00:00.000Z', hasta: '2026-11-28T00:00:00.000Z' }, calculadoEn: '2026-11-28T00:00:00.000Z',
  designacionesPendientes: 0, reasignacionesPendientes: 0, sedesOperativas: 0, operadoresActivos: 0,
  porEstado: { REGISTRADO: 0, EN_REVISION: 0, EN_ATENCION: 0 }, cerrados7d: { ATENDIDO: 0, DESCARTADO: 0 }, minutosHastaAsignacion: null,
};

/** Indicadores del doble (cambio 9): ceros calculados salvo que la prueba instale los suyos. */
export const indicadoresVacios = (rol: 'operador' | 'administrador') => ({
  rol, ambito: rol === 'operador' ? 'sede' : 'area',
  periodo: { dias: 30, desde: '2026-10-29T15:00:00.000Z', hasta: '2026-11-28T15:00:00.000Z' }, calculadoEn: '2026-11-28T15:00:00.000Z',
  total: { valor: 0 }, cerrados: { ATENDIDO: { valor: 0 }, DESCARTADO: { valor: 0 } }, minutosHastaAsignacion: null,
  porDistrito: [], porCategoria: [], porDiaSemana: [], porFranja: [],
});

/** API de un servidor ficticio con estado de sesion: simula la cookie sin que la web la toque. */
export function servidorFalso(opciones: { sesion?: UsuarioInstitucional | null; contenido?: ContenidoPublico } = {}) {
  const estado = { sesion: opciones.sesion ?? null as UsuarioInstitucional | null };
  const manejador: Manejador = ({ metodo, ruta, cuerpo }) => {
    if (ruta === '/api/v1/publico/contenido') return json(200, opciones.contenido ?? contenido());
    if (ruta === '/api/v1/auth/institucional/sesion' && metodo === 'GET') {
      return estado.sesion ? json(200, { usuario: estado.sesion, expiresAt: '2026-11-22T00:00:00.000Z' }) : json(401, { error: { code: 'UNAUTHENTICATED' } });
    }
    if (ruta === '/api/v1/auth/institucional/sesion' && metodo === 'DELETE') {
      estado.sesion = null;
      return json(204);
    }
    if (ruta === '/api/v1/auth/institucional/sesiones') {
      const c = cuerpo as { correo: string; contrasena: string };
      if (c.correo === admin.correo && c.contrasena === 'contraseña-correcta-123') {
        estado.sesion = admin;
        return json(200, { usuario: admin, expiresAt: '2026-11-22T00:00:00.000Z' });
      }
      if (c.correo === operador.correo && c.contrasena === 'contraseña-correcta-123') {
        estado.sesion = operador;
        return json(200, { usuario: operador, expiresAt: '2026-11-22T00:00:00.000Z' });
      }
      return json(401, { error: { code: 'INVALID_CREDENTIALS' } });
    }
    const panel = /^\/api\/v1\/(administrador|operador)\/panel$/.exec(ruta);
    if (panel) {
      if (!estado.sesion) return json(401, { error: { code: 'UNAUTHENTICATED' } });
      if (estado.sesion.rol !== panel[1]) return json(403, { error: { code: 'FORBIDDEN' } });
      return json(200, { usuario: estado.sesion, secciones: panel[1] === 'administrador' ? SECCIONES_ADMIN : SECCIONES_OPERADOR });
    }
    // P8: avisos, resumen e historial vacios por defecto (las pruebas de la campana instalan los suyos).
    if (ruta.startsWith('/api/v1/avisos') || ruta.startsWith('/api/v1/panel/')) {
      if (!estado.sesion) return json(401, { error: { code: 'UNAUTHENTICATED' } });
      if (ruta.startsWith('/api/v1/avisos?')) return json(200, { datos: [] });
      if (ruta === '/api/v1/avisos/contador') return json(200, { noLeidos: 0 });
      if (ruta === '/api/v1/avisos/lectura') return json(200, { marcados: 0 });
      if (ruta === '/api/v1/panel/resumen') return json(200, estado.sesion.rol === 'operador' ? resumenOperadorVacio : resumenAdminVacio);
      if (ruta.startsWith('/api/v1/panel/indicadores')) return json(200, indicadoresVacios(estado.sesion.rol));
      // panel-admin-reportes-periodo: sin informes ni incidentes por defecto.
      if (ruta.startsWith('/api/v1/panel/informes') && metodo === 'GET') return json(200, { elementos: [] });
      if (ruta.startsWith('/api/v1/panel/admin/incidentes') && metodo === 'GET') {
        if (estado.sesion.rol !== 'administrador') return json(403, { error: { code: 'FORBIDDEN' } });
        return json(200, { periodo: { desde: '2026-10-29T05:00:00.000Z', hasta: '2026-11-28T15:00:00.000Z' }, filtros: {}, elementos: [], siguiente: null });
      }
      if (ruta.startsWith('/api/v1/panel/historial')) {
        return json(200, { periodo: { desde: '2026-11-21T00:00:00.000Z', hasta: '2026-11-28T00:00:00.000Z' }, alcance: 'INCIDENTES', datos: [], siguiente: null });
      }
    }
    // Consolidacion 12: auditoria de organizacion vacia por defecto.
    if (ruta.startsWith('/api/v1/administrador/organizacion/historial')) {
      if (estado.sesion?.rol !== 'administrador') return json(estado.sesion ? 403 : 401, { error: { code: estado.sesion ? 'FORBIDDEN' : 'UNAUTHENTICATED' } });
      return json(200, { periodo: { desde: '2026-11-21T00:00:00.000Z', hasta: '2026-11-28T00:00:00.000Z' }, datos: [], siguiente: null });
    }
    // P4.2: sin casos por defecto (las pruebas de bandeja y pendientes instalan los suyos).
    if (ruta.startsWith('/api/v1/admin/enrutamientos-pendientes') && metodo === 'GET') {
      if (estado.sesion?.rol !== 'administrador') return json(estado.sesion ? 403 : 401, { error: { code: estado.sesion ? 'FORBIDDEN' : 'UNAUTHENTICATED' } });
      return json(200, { elementos: [], siguiente: null });
    }
    if (ruta.startsWith('/api/v1/operador/incidentes') && metodo === 'GET') {
      if (estado.sesion?.rol !== 'operador') return json(estado.sesion ? 403 : 401, { error: { code: estado.sesion ? 'FORBIDDEN' : 'UNAUTHENTICATED' } });
      return ruta === '/api/v1/operador/incidentes' ? json(200, { elementos: [], siguiente: null }) : json(404, { error: { code: 'NOT_FOUND' } });
    }
    return json(404, { error: { code: 'NOT_FOUND' } });
  };
  return { estado, manejador };
}

export function renderizarApp(ruta = '/') {
  return render(
    <MemoryRouter initialEntries={[ruta]}>
      <ProveedorSesion>
        <App />
      </ProveedorSesion>
    </MemoryRouter>,
  );
}
