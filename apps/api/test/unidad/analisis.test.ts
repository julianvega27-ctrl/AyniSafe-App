import { describe, expect, it } from '@jest/globals';
import {
  CONSUMIDOR_DUPLICADOS,
  coincide,
  distanciaMetros,
  ServicioSugerencias,
  type EstadoIncidenteAnalisis,
  type ParametrosDuplicados,
  type ParticipacionAnalisis,
} from '../../src/modules/analisis';
import {
  cajaDelimitadora,
  distanciaExpuesta,
  otroDelPar,
  parCanonico,
  transicionAdmitida,
  validarDescarte,
  ValidacionAnalisisError,
  type Coincidencia,
  type EstadoSugerencia,
  type HechoComparable,
} from '../../src/modules/analisis/dominio/duplicados';
import type { AnalisisRepositorio, Candidato, HechoAnalisis, SugerenciaGuardada } from '../../src/modules/analisis/aplicacion/puertos';
import {
  NoResponsableAnalisisError,
  SinAmbitoAnalisisError,
  SugerenciaNoDisponibleError,
  SugerenciaNoPendienteError,
} from '../../src/modules/analisis/aplicacion/sugerencias';
import type { EventoPersistido } from '../../src/compartido/eventos/eventos';

/** Consolidacion 5 (RF13): reglas puras y servicio de posibles duplicados con dobles. */

const P: ParametrosDuplicados = { version: 'dup-2026-11-29', mismaCategoria: true, distanciaM: 300, ventanaMin: 120 };
const BASE = { latitud: -13.1588, longitud: -74.2232 };
/** Desplazamiento en metros hacia el norte (1 grado de latitud = 111 194,9 m con R = 6 371 km). */
const alNorte = (m: number) => ({ latitud: BASE.latitud + m / 111_194.93, longitud: BASE.longitud });
const T0 = new Date('2026-11-29T12:00:00.000Z');
const min = (n: number) => new Date(T0.getTime() + n * 60_000);
const hecho = (id: string, extra: Partial<HechoComparable> = {}): HechoComparable => ({
  incidenteId: id,
  categoriaId: 'robo',
  ...BASE,
  ocurridoEn: T0,
  ...extra,
});

const ID = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const A = ID(1);
const B = ID(2);
const C = ID(3);
const OP = ID(90);

describe('reglas de posibles duplicados', () => {
  it('haversine coincide con la distancia conocida', () => {
    expect(distanciaMetros(BASE, alNorte(300))).toBeCloseTo(300, 0);
    expect(distanciaMetros(BASE, BASE)).toBe(0);
  });

  it('acepta los limites exactos y rechaza un poco mas', () => {
    expect(coincide(hecho(A), hecho(B, { ...alNorte(299.9), ocurridoEn: min(120) }), P)).toEqual({ distanciaM: 300, diferenciaMin: 120 });
    expect(coincide(hecho(A), hecho(B, alNorte(301)), P)).toBeNull();
    expect(coincide(hecho(A), hecho(B, { ocurridoEn: min(121) }), P)).toBeNull();
    expect(coincide(hecho(A), hecho(B, { ocurridoEn: min(-121) }), P)).toBeNull();
  });

  it('exige la misma categoria y descarta el mismo incidente', () => {
    expect(coincide(hecho(A), hecho(B, { categoriaId: 'incendio' }), P)).toBeNull();
    expect(coincide(hecho(A), hecho(A), P)).toBeNull();
    expect(coincide(hecho(A), hecho(B, { ...alNorte(120), ocurridoEn: min(40) }), P)).toEqual({ distanciaM: 120, diferenciaMin: 40 });
  });

  it('la caja delimitadora contiene el circulo', () => {
    const caja = cajaDelimitadora(BASE, 300);
    const n = alNorte(299);
    expect(n.latitud).toBeLessThan(caja.latMax);
    expect(caja.latMin).toBeLessThan(BASE.latitud);
    expect(caja.lonMax - caja.lonMin).toBeGreaterThan(caja.latMax - caja.latMin);
  });

  it('par canonico sin importar el orden', () => {
    expect(parCanonico(B, A)).toEqual({ menor: A, mayor: B });
    expect(parCanonico(A, B)).toEqual({ menor: A, mayor: B });
    expect(() => parCanonico(A, A)).toThrow();
    expect(otroDelPar({ menor: A, mayor: B }, B)).toBe(A);
  });

  it('descartada y confirmada son definitivas; obsoleta puede reactivarse', () => {
    const t = (d: EstadoSugerencia, h: EstadoSugerencia) => transicionAdmitida(d, h);
    expect(t('pendiente', 'descartada')).toBe(true);
    expect(t('obsoleta', 'pendiente')).toBe(true);
    expect(t('obsoleta', 'confirmada')).toBe(true);
    expect(t('descartada', 'pendiente')).toBe(false);
    expect(t('confirmada', 'obsoleta')).toBe(false);
  });

  it('distancia expuesta en decenas de metros', () => {
    expect(distanciaExpuesta(124)).toBe(120);
    expect(distanciaExpuesta(125)).toBe(130);
  });

  it('valida el motivo del descarte', () => {
    expect(validarDescarte({ motivo: '  Son dos hechos distintos  ' })).toEqual({ motivo: 'Son dos hechos distintos' });
    expect(() => validarDescarte({ motivo: 'corto' })).toThrow(ValidacionAnalisisError);
    expect(() => validarDescarte({ motivo: 'x'.repeat(501) })).toThrow(ValidacionAnalisisError);
    expect(() => validarDescarte({ motivo: 'Son dos hechos distintos', extra: 1 })).toThrow(ValidacionAnalisisError);
    expect(() => validarDescarte(null)).toThrow(ValidacionAnalisisError);
    expect(() => validarDescarte([])).toThrow(ValidacionAnalisisError);
  });
});

/** Repositorio en memoria con la misma semantica que el adaptador Prisma. */
class RepositorioMemoria implements AnalisisRepositorio {
  readonly hechos = new Map<string, HechoAnalisis>();
  readonly sugerencias = new Map<string, SugerenciaGuardada & Coincidencia & { version: string; motivo?: string }>();
  private n = 0;

  async parametrosVigentes() {
    return P;
  }
  async guardarHecho(h: HechoAnalisis) {
    this.hechos.set(h.incidenteId, h);
  }
  async candidatos(h: HechoComparable, p: ParametrosDuplicados): Promise<readonly Candidato[]> {
    return [...this.hechos.values()]
      .filter((o) => o.abierto && !o.vinculado)
      .flatMap((o) => {
        const c = coincide(h, o, p);
        return c ? [{ incidenteId: o.incidenteId, ...c }] : [];
      });
  }
  private buscar(menor: string, mayor: string) {
    return [...this.sugerencias.values()].find((s) => s.menor === menor && s.mayor === mayor);
  }
  async sugerir(par: { menor: string; mayor: string }, c: Coincidencia, version: string) {
    const s = this.buscar(par.menor, par.mayor);
    if (!s) {
      const id = ID(100 + ++this.n);
      this.sugerencias.set(id, { id, ...par, estado: 'pendiente', ...c, version });
    } else if (s.estado === 'obsoleta') {
      this.sugerencias.set(s.id, { ...s, estado: 'pendiente', ...c, version });
    }
  }
  async obsoletarPendientes(incidenteId: string, conservar: readonly string[]) {
    let n = 0;
    for (const s of this.sugerencias.values()) {
      if (s.estado !== 'pendiente' || (s.menor !== incidenteId && s.mayor !== incidenteId)) continue;
      if (conservar.includes(otroDelPar(s, incidenteId))) continue;
      this.sugerencias.set(s.id, { ...s, estado: 'obsoleta' });
      n++;
    }
    return n;
  }
  async confirmar(par: { menor: string; mayor: string }) {
    const s = this.buscar(par.menor, par.mayor);
    if (!s || !['pendiente', 'obsoleta'].includes(s.estado)) return false;
    this.sugerencias.set(s.id, { ...s, estado: 'confirmada' });
    return true;
  }
  async pendientesDe(incidenteId: string) {
    return [...this.sugerencias.values()]
      .filter((s) => s.estado === 'pendiente' && (s.menor === incidenteId || s.mayor === incidenteId))
      .map((s) => ({ id: s.id, otroId: otroDelPar(s, incidenteId), distanciaM: s.distanciaM, diferenciaMin: s.diferenciaMin }));
  }
  async sugerencia(id: string) {
    return this.sugerencias.get(id) ?? null;
  }
  async descartar(id: string, _operadorId: string, motivo: string) {
    const s = this.sugerencias.get(id);
    if (s?.estado !== 'pendiente') return 'no_pendiente' as const;
    this.sugerencias.set(id, { ...s, estado: 'descartada', motivo });
    return 'descartada' as const;
  }
  estado(a: string, b: string) {
    const par = parCanonico(a, b);
    return this.buscar(par.menor, par.mayor)?.estado;
  }
}

interface Mundo {
  estados: Map<string, EstadoIncidenteAnalisis>;
  ubicaciones: Map<string, { latitud: number; longitud: number; ocurridoEn: Date }>;
  visibles: Map<string, ParticipacionAnalisis>;
  sinAmbito: boolean;
}

function montar() {
  const repo = new RepositorioMemoria();
  const mundo: Mundo = { estados: new Map(), ubicaciones: new Map(), visibles: new Map(), sinAmbito: false };
  const servicio = new ServicioSugerencias({
    repositorio: repo,
    operaciones: {
      estado: async (id) => mundo.estados.get(id) ?? null,
      visibles: async (_op, ids) => (mundo.sinAmbito ? 'sin_ambito' : new Map(ids.flatMap((id) => (mundo.visibles.has(id) ? [[id, mundo.visibles.get(id)!]] : [])))),
    },
    envios: { ubicacion: async (id) => mundo.ubicaciones.get(id) ?? null },
    catalogos: { categorias: async () => new Map([['robo', 'Robo']]), distritos: async () => new Map([['DIS-01', 'Ayacucho']]) },
  });
  const incidente = (id: string, extra: { categoriaId?: string; norte?: number; minutos?: number; abierto?: boolean; vinculado?: boolean } = {}) => {
    mundo.estados.set(id, { categoriaId: extra.categoriaId ?? 'robo', abierto: extra.abierto ?? true, vinculado: extra.vinculado ?? false });
    mundo.ubicaciones.set(id, { ...alNorte(extra.norte ?? 0), ocurridoEn: min(extra.minutos ?? 0) });
  };
  const ver = (id: string, extra: Partial<ParticipacionAnalisis> = {}) =>
    mundo.visibles.set(id, {
      referencia: `INC-${id.slice(-5)}`,
      estado: 'EN_REVISION',
      categoriaId: 'robo',
      distritoId: 'DIS-01',
      registradoEn: T0,
      papel: 'principal',
      responsableId: OP,
      vinculado: false,
      ...extra,
    });
  let ev = 0;
  const evento = (tipo: string, incidenteId: string, carga: Record<string, string | null> = {}): EventoPersistido => ({
    id: ID(500 + ++ev),
    tipo,
    version: 1,
    agregadoId: incidenteId,
    ocurridoEn: T0,
    carga: { incidenteId, ...carga },
  });
  const enrutado = (id: string) => servicio.manejar(evento('EnrutamientoResuelto', id, { resultado: 'completo', origen: 'regla' }));
  return { repo, mundo, servicio, incidente, ver, evento, enrutado };
}

describe('consumidor analisis.duplicados', () => {
  it('se registra sobre EnrutamientoResuelto y HechoIncidente', () => {
    const c = montar().servicio.consumidor();
    expect(c.nombre).toBe(CONSUMIDOR_DUPLICADOS);
    expect(c.tipos).toEqual(['EnrutamientoResuelto', 'HechoIncidente']);
  });

  it('sugiere un par que cumple y no los que no cumplen', async () => {
    const m = montar();
    m.incidente(A);
    m.incidente(B, { norte: 120, minutos: 40 });
    m.incidente(C, { norte: 450 });
    for (const id of [A, B, C]) await m.enrutado(id);
    expect(m.repo.sugerencias.size).toBe(1);
    expect(m.repo.estado(A, B)).toBe('pendiente');
    expect([...m.repo.sugerencias.values()][0]).toMatchObject({ distanciaM: 120, diferenciaMin: 40, version: P.version });
  });

  it('una entrega repetida no duplica la sugerencia', async () => {
    const m = montar();
    m.incidente(A);
    m.incidente(B, { norte: 50 });
    await m.enrutado(A);
    await m.enrutado(B);
    await m.enrutado(B);
    await m.enrutado(A);
    expect(m.repo.sugerencias.size).toBe(1);
  });

  it('un evento antiguo usa el estado actual: un caso cerrado no se sugiere', async () => {
    const m = montar();
    m.incidente(A, { abierto: false });
    m.incidente(B, { norte: 50 });
    await m.enrutado(A);
    await m.enrutado(B);
    expect(m.repo.sugerencias.size).toBe(0);
    expect(m.repo.hechos.get(A)?.abierto).toBe(false);
  });

  it('sin estado o sin ubicacion no hace nada', async () => {
    const m = montar();
    await m.enrutado(A);
    m.mundo.estados.set(B, { categoriaId: 'robo', abierto: true, vinculado: false });
    await m.enrutado(B);
    expect(m.repo.hechos.size).toBe(0);
  });

  it('ignora eventos ajenos, acciones sin efecto e identificadores invalidos', async () => {
    const m = montar();
    m.incidente(A);
    await m.servicio.manejar(m.evento('HechoIncidente', A, { accion: 'asumir' }));
    await m.servicio.manejar(m.evento('HechoIncidente', A, {}));
    await m.servicio.manejar(m.evento('AvisoCreado', A));
    await m.servicio.manejar({ ...m.evento('EnrutamientoResuelto', A), agregadoId: 'x', carga: { incidenteId: 'no-uuid' } });
    expect(m.repo.hechos.size).toBe(0);
  });

  it('la vinculacion confirma el par y deja obsoletas las demas pendientes del duplicado', async () => {
    const m = montar();
    m.incidente(A);
    m.incidente(B, { norte: 50 });
    m.incidente(C, { norte: 100 });
    for (const id of [A, B, C]) await m.enrutado(id);
    expect(m.repo.sugerencias.size).toBe(3);
    m.incidente(B, { norte: 50, vinculado: true });
    await m.servicio.manejar(m.evento('HechoIncidente', B, { accion: 'vincular', valorNuevo: A }));
    expect(m.repo.estado(A, B)).toBe('confirmada');
    expect(m.repo.estado(B, C)).toBe('obsoleta');
    expect(m.repo.estado(A, C)).toBe('pendiente');
  });

  it('el cierre deja obsoletas las pendientes', async () => {
    const m = montar();
    m.incidente(A);
    m.incidente(B, { norte: 50 });
    await m.enrutado(A);
    await m.enrutado(B);
    m.incidente(A, { abierto: false });
    await m.servicio.manejar(m.evento('HechoIncidente', A, { accion: 'transicion', valorNuevo: 'CERRADO:ATENDIDO' }));
    expect(m.repo.estado(A, B)).toBe('obsoleta');
  });

  it('la correccion de categoria deja obsoletas las que ya no cumplen, sugiere las nuevas y reactiva al volver', async () => {
    const m = montar();
    m.incidente(A);
    m.incidente(B, { norte: 50 });
    m.incidente(C, { norte: 80, categoriaId: 'incendio' });
    for (const id of [A, B, C]) await m.enrutado(id);
    m.incidente(A, { categoriaId: 'incendio' });
    await m.enrutado(A);
    expect(m.repo.estado(A, B)).toBe('obsoleta');
    expect(m.repo.estado(A, C)).toBe('pendiente');
    m.incidente(A, { categoriaId: 'robo' });
    await m.enrutado(A);
    expect(m.repo.estado(A, B)).toBe('pendiente');
    expect(m.repo.estado(A, C)).toBe('obsoleta');
  });

  it('un par descartado no reaparece', async () => {
    const m = montar();
    m.incidente(A);
    m.incidente(B, { norte: 50 });
    await m.enrutado(A);
    await m.enrutado(B);
    const id = [...m.repo.sugerencias.keys()][0]!;
    await m.repo.descartar(id, OP, 'Son dos hechos distintos');
    await m.enrutado(A);
    await m.enrutado(B);
    expect(m.repo.estado(A, B)).toBe('descartada');
  });
});

describe('consulta y descarte', () => {
  async function conPar() {
    const m = montar();
    m.incidente(A);
    m.incidente(B, { norte: 124, minutos: 40 });
    await m.enrutado(A);
    await m.enrutado(B);
    m.ver(A);
    m.ver(B);
    const sugerenciaId = [...m.repo.sugerencias.keys()][0]!;
    return { ...m, sugerenciaId };
  }

  it('devuelve el otro incidente visible sin coordenadas ni datos del informante', async () => {
    const m = await conPar();
    const r = await m.servicio.consultar(OP, A);
    expect(r).toEqual([
      {
        id: m.sugerenciaId,
        incidente: {
          id: B,
          referencia: `INC-${B.slice(-5)}`,
          categoria: { id: 'robo', nombre: 'Robo' },
          distrito: { id: 'DIS-01', nombre: 'Ayacucho' },
          estado: 'EN_REVISION',
          registradoEn: T0.toISOString(),
        },
        distanciaM: 120,
        diferenciaMin: 40,
      },
    ]);
    expect(JSON.stringify(r)).not.toMatch(/latitud|longitud|descripcion|telefono|autor/);
  });

  it('oculta el otro si la sede no lo ve, si esta cerrado o vinculado, y sin pendientes responde vacio', async () => {
    const m = await conPar();
    m.mundo.visibles.delete(B);
    expect(await m.servicio.consultar(OP, A)).toEqual([]);
    m.ver(B, { estado: 'CERRADO' });
    expect(await m.servicio.consultar(OP, A)).toEqual([]);
    m.ver(B, { vinculado: true });
    expect(await m.servicio.consultar(OP, A)).toEqual([]);
    m.ver(B);
    m.ver(A, { vinculado: true });
    expect(await m.servicio.consultar(OP, A)).toEqual([]);
    m.ver(C);
    expect(await m.servicio.consultar(OP, C)).toEqual([]);
  });

  it('un incidente no visible o invalido es 404 y sin sede habilitada es 403', async () => {
    const m = await conPar();
    m.mundo.visibles.delete(A);
    await expect(m.servicio.consultar(OP, A)).rejects.toBeInstanceOf(SugerenciaNoDisponibleError);
    await expect(m.servicio.consultar(OP, 'x')).rejects.toBeInstanceOf(SugerenciaNoDisponibleError);
    m.mundo.sinAmbito = true;
    await expect(m.servicio.consultar(OP, A)).rejects.toBeInstanceOf(SinAmbitoAnalisisError);
  });

  it('el responsable descarta; la sugerencia deja de mostrarse en ambos incidentes', async () => {
    const m = await conPar();
    expect(await m.servicio.descartar(OP, A, m.sugerenciaId, { motivo: 'Son dos hechos distintos' })).toEqual({ descartada: true });
    expect(m.repo.sugerencias.get(m.sugerenciaId)).toMatchObject({ estado: 'descartada', motivo: 'Son dos hechos distintos' });
    expect(await m.servicio.consultar(OP, A)).toEqual([]);
    expect(await m.servicio.consultar(OP, B)).toEqual([]);
    await expect(m.servicio.descartar(OP, A, m.sugerenciaId, { motivo: 'Son dos hechos distintos' })).rejects.toBeInstanceOf(SugerenciaNoPendienteError);
  });

  it('sin ser responsable de la principal es 403 y la sugerencia sigue pendiente', async () => {
    const m = await conPar();
    m.ver(A, { responsableId: ID(91) });
    await expect(m.servicio.descartar(OP, A, m.sugerenciaId, { motivo: 'Son dos hechos distintos' })).rejects.toBeInstanceOf(NoResponsableAnalisisError);
    m.ver(A, { papel: 'apoyo' });
    await expect(m.servicio.descartar(OP, A, m.sugerenciaId, { motivo: 'Son dos hechos distintos' })).rejects.toBeInstanceOf(NoResponsableAnalisisError);
    expect(m.repo.estado(A, B)).toBe('pendiente');
  });

  it('una sugerencia ajena, inexistente o con el otro no visible es 404', async () => {
    const m = await conPar();
    await expect(m.servicio.descartar(OP, A, ID(999), { motivo: 'Son dos hechos distintos' })).rejects.toBeInstanceOf(SugerenciaNoDisponibleError);
    await expect(m.servicio.descartar(OP, A, 'x', { motivo: 'Son dos hechos distintos' })).rejects.toBeInstanceOf(SugerenciaNoDisponibleError);
    m.ver(C);
    await expect(m.servicio.descartar(OP, C, m.sugerenciaId, { motivo: 'Son dos hechos distintos' })).rejects.toBeInstanceOf(SugerenciaNoDisponibleError);
    m.mundo.visibles.delete(B);
    await expect(m.servicio.descartar(OP, A, m.sugerenciaId, { motivo: 'Son dos hechos distintos' })).rejects.toBeInstanceOf(SugerenciaNoDisponibleError);
  });

  it('valida el motivo antes de consultar', async () => {
    const m = await conPar();
    await expect(m.servicio.descartar(OP, A, m.sugerenciaId, { motivo: 'no' })).rejects.toBeInstanceOf(ValidacionAnalisisError);
  });
});
