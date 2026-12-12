/**
 * Contenido publico de AyniSafe y su validacion. Puro y sin dependencias: lo usan el arranque,
 * la ruta y las pruebas. Una seccion solo publica texto cuando esta aprobada; un contacto solo
 * se publica completo (institucion, numero, cobertura, fuente y fecha de verificacion).
 */
export type EstadoAprobacion = 'aprobado' | 'pendiente';

export interface Persona {
  readonly nombre: string;
  readonly rol: string;
}

export interface SeccionTexto {
  readonly titulo: string;
  readonly texto: string;
}

export interface ContactoEmergencia {
  readonly institucion: string;
  readonly numero: string;
  readonly cobertura: string;
  readonly fuente: string;
  /** Fecha (AAAA-MM-DD) en que se verifico el contacto. */
  readonly verificadoAt: string;
}

/**
 * Seccion de aplicacion. `pasos`, `destinatario`, `mapa`, `importante` y `enlaces` son el contenido estructurado de
 * «Conoce AyniSafe» (cambio ajustes-ui-ux-movil, version 9): opcionales y todos juntos. `funcionamiento` se conserva
 * para la web y para las versiones anteriores de la app.
 */
export interface SeccionApp {
  readonly estado: EstadoAprobacion;
  readonly finalidad?: string;
  readonly funcionamiento?: string;
  readonly pasos?: readonly SeccionTexto[];
  readonly destinatario?: string;
  readonly mapa?: string;
  readonly importante?: readonly string[];
  readonly enlaces?: { readonly privacidad: string; readonly desarrolladores: string };
}

export interface ContenidoPublico {
  readonly version: number;
  readonly actualizadoAt: string;
  readonly app: SeccionApp;
  /** Alcance del piloto: pendiente y sin texto hasta que el equipo lo apruebe. */
  readonly piloto: { readonly estado: EstadoAprobacion; readonly texto?: string };
  readonly desarrolladores: { readonly estado: EstadoAprobacion; readonly personas?: readonly Persona[] };
  readonly privacidad: { readonly estado: EstadoAprobacion; readonly secciones?: readonly SeccionTexto[] };
  readonly contactos: { readonly estado: EstadoAprobacion; readonly items: readonly ContactoEmergencia[] };
  /** Terminos y condiciones de la pagina publica `/terminos`; aprobacion propia. */
  readonly terminos: { readonly estado: EstadoAprobacion; readonly secciones?: readonly SeccionTexto[] };
  /**
   * Guia de uso para la portada web (cambio portada-pasos-emergencia): aviso de emergencia, cuatro pasos
   * y nota del piloto. Aprobacion propia; los clientes que no la conocen la ignoran.
   */
  readonly guia: {
    readonly estado: EstadoAprobacion;
    readonly aviso?: string;
    readonly pasos?: readonly SeccionTexto[];
    readonly notaPiloto?: string;
  };
}

/** Numero exacto de pasos de la guia aprobada. */
export const PASOS_GUIA = 4;

/** Pasos del contenido estructurado de «Conoce AyniSafe». */
export const PASOS_APP = 4;

export type ResultadoContenido =
  | { readonly ok: true; readonly contenido: ContenidoPublico }
  | { readonly ok: false; readonly errores: readonly string[] };

const FECHA = /^\d{4}-\d{2}-\d{2}$/;
const NUMERO = /^\+?[0-9]{3,15}$/;

type Obj = Record<string, unknown>;

function esObjeto(v: unknown): v is Obj {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function textoNoVacio(v: unknown): v is string {
  return typeof v === 'string' && v.trim() !== '';
}

function fechaValida(v: unknown): v is string {
  return typeof v === 'string' && FECHA.test(v) && !Number.isNaN(Date.parse(`${v}T00:00:00Z`));
}

function claves(o: Obj, permitidas: readonly string[], donde: string, errores: string[]): void {
  for (const k of Object.keys(o)) if (!permitidas.includes(k)) errores.push(`${donde}: campo no admitido «${k}»`);
}

function estadoDe(o: Obj, donde: string, errores: string[]): EstadoAprobacion | undefined {
  if (o.estado === 'aprobado' || o.estado === 'pendiente') return o.estado;
  errores.push(`${donde}: estado debe ser «aprobado» o «pendiente»`);
  return undefined;
}

function lista(o: Obj, campo: string, donde: string, errores: string[]): unknown[] {
  const v = o[campo];
  if (v === undefined) return [];
  if (!Array.isArray(v)) {
    errores.push(`${donde}.${campo}: debe ser una lista`);
    return [];
  }
  return v;
}

/** Valida la fuente completa. Devuelve todos los errores, sin lanzar. */
/** Contenido estructurado de «Conoce AyniSafe»: todos los campos juntos y sin textos vacios. */
function validarEstructuraApp(app: Obj, errores: string[]): void {
  const pasos = Array.isArray(app.pasos) ? app.pasos : [];
  if (pasos.length !== PASOS_APP) errores.push(`app.pasos: exige exactamente ${PASOS_APP} pasos`);
  pasos.forEach((p, i) => {
    if (!esObjeto(p) || !textoNoVacio(p.titulo) || !textoNoVacio(p.texto)) errores.push(`app.pasos[${i}]: exige titulo y texto`);
    else claves(p, ['titulo', 'texto'], `app.pasos[${i}]`, errores);
  });
  if (!textoNoVacio(app.destinatario)) errores.push('app.destinatario: texto obligatorio');
  if (!textoNoVacio(app.mapa)) errores.push('app.mapa: texto obligatorio');
  if (!Array.isArray(app.importante) || app.importante.length === 0 || !app.importante.every(textoNoVacio)) {
    errores.push('app.importante: lista no vacia de textos no vacios');
  }
  const enlaces = app.enlaces;
  if (!esObjeto(enlaces) || !textoNoVacio(enlaces.privacidad) || !textoNoVacio(enlaces.desarrolladores)) {
    errores.push('app.enlaces: exige privacidad y desarrolladores');
  } else claves(enlaces, ['privacidad', 'desarrolladores'], 'app.enlaces', errores);
}

export function validarContenido(entrada: unknown): ResultadoContenido {
  const errores: string[] = [];
  if (!esObjeto(entrada)) return { ok: false, errores: ['el contenido debe ser un objeto'] };
  claves(entrada, ['version', 'actualizadoAt', 'app', 'piloto', 'desarrolladores', 'privacidad', 'terminos', 'contactos', 'guia'], 'contenido', errores);

  if (!Number.isInteger(entrada.version) || (entrada.version as number) < 1) errores.push('version: entero >= 1 obligatorio');
  if (!fechaValida(entrada.actualizadoAt)) errores.push('actualizadoAt: fecha AAAA-MM-DD obligatoria');

  // app
  const app = entrada.app;
  if (!esObjeto(app)) errores.push('app: obligatoria');
  else {
    claves(app, ['estado', 'finalidad', 'funcionamiento', 'pasos', 'destinatario', 'mapa', 'importante', 'enlaces'], 'app', errores);
    const estado = estadoDe(app, 'app', errores);
    const hayEstructura = ['pasos', 'destinatario', 'mapa', 'importante', 'enlaces'].some((k) => app[k] !== undefined);
    const hayTexto = app.finalidad !== undefined || app.funcionamiento !== undefined || hayEstructura;
    if (estado === 'aprobado' && !(textoNoVacio(app.finalidad) && textoNoVacio(app.funcionamiento))) {
      errores.push('app: aprobada exige finalidad y funcionamiento');
    }
    if (estado === 'pendiente' && hayTexto) errores.push('app: pendiente no lleva texto');
    if (hayEstructura) validarEstructuraApp(app, errores);
  }

  // piloto
  const piloto = entrada.piloto;
  if (!esObjeto(piloto)) errores.push('piloto: obligatoria');
  else {
    claves(piloto, ['estado', 'texto'], 'piloto', errores);
    const estado = estadoDe(piloto, 'piloto', errores);
    if (estado === 'aprobado' && !textoNoVacio(piloto.texto)) errores.push('piloto: aprobada exige texto');
    if (estado === 'pendiente' && piloto.texto !== undefined) errores.push('piloto: pendiente no lleva texto');
  }

  // desarrolladores
  const dev = entrada.desarrolladores;
  if (!esObjeto(dev)) errores.push('desarrolladores: obligatoria');
  else {
    claves(dev, ['estado', 'personas'], 'desarrolladores', errores);
    const estado = estadoDe(dev, 'desarrolladores', errores);
    const personas = lista(dev, 'personas', 'desarrolladores', errores);
    personas.forEach((p, i) => {
      if (!esObjeto(p) || !textoNoVacio(p.nombre) || !textoNoVacio(p.rol)) errores.push(`desarrolladores.personas[${i}]: exige nombre y rol`);
      else claves(p, ['nombre', 'rol'], `desarrolladores.personas[${i}]`, errores);
    });
    if (estado === 'aprobado' && personas.length === 0) errores.push('desarrolladores: aprobada exige al menos una persona');
    if (estado === 'pendiente' && personas.length > 0) errores.push('desarrolladores: pendiente no lleva personas');
  }

  // privacidad y terminos: documentos legales por secciones.
  for (const nombre of ['privacidad', 'terminos'] as const) {
    const doc = entrada[nombre];
    if (!esObjeto(doc)) {
      errores.push(`${nombre}: obligatoria`);
      continue;
    }
    claves(doc, ['estado', 'secciones'], nombre, errores);
    const estado = estadoDe(doc, nombre, errores);
    const secciones = lista(doc, 'secciones', nombre, errores);
    secciones.forEach((s, i) => {
      if (!esObjeto(s) || !textoNoVacio(s.titulo) || !textoNoVacio(s.texto)) errores.push(`${nombre}.secciones[${i}]: exige titulo y texto`);
      else claves(s, ['titulo', 'texto'], `${nombre}.secciones[${i}]`, errores);
    });
    if (estado === 'aprobado' && secciones.length === 0) errores.push(`${nombre}: aprobada exige al menos una seccion con texto`);
    if (estado === 'pendiente' && secciones.length > 0) errores.push(`${nombre}: pendiente no lleva texto`);
  }

  // contactos
  const con = entrada.contactos;
  if (!esObjeto(con)) errores.push('contactos: obligatoria');
  else {
    claves(con, ['estado', 'items'], 'contactos', errores);
    const estado = estadoDe(con, 'contactos', errores);
    if (!Array.isArray(con.items)) errores.push('contactos.items: debe ser una lista (vacia si no hay contactos aprobados)');
    const items = Array.isArray(con.items) ? con.items : [];
    items.forEach((c, i) => {
      const donde = `contactos.items[${i}]`;
      if (!esObjeto(c)) {
        errores.push(`${donde}: debe ser un objeto`);
        return;
      }
      claves(c, ['institucion', 'numero', 'cobertura', 'fuente', 'verificadoAt'], donde, errores);
      for (const campo of ['institucion', 'cobertura', 'fuente'] as const) {
        if (!textoNoVacio(c[campo])) errores.push(`${donde}: falta ${campo}`);
      }
      if (typeof c.numero !== 'string' || !NUMERO.test(c.numero)) errores.push(`${donde}: numero invalido`);
      if (!fechaValida(c.verificadoAt)) errores.push(`${donde}: falta la fecha de verificacion (AAAA-MM-DD)`);
    });
    if (estado === 'aprobado' && items.length === 0) errores.push('contactos: aprobado exige al menos un contacto');
    if (estado === 'pendiente' && items.length > 0) errores.push('contactos: pendiente no publica contactos');
  }

  // guia (portada-pasos-emergencia): aprobada exige aviso, exactamente cuatro pasos y nota del piloto.
  const guia = entrada.guia;
  if (!esObjeto(guia)) errores.push('guia: obligatoria');
  else {
    claves(guia, ['estado', 'aviso', 'pasos', 'notaPiloto'], 'guia', errores);
    const estado = estadoDe(guia, 'guia', errores);
    const pasos = lista(guia, 'pasos', 'guia', errores);
    pasos.forEach((p, i) => {
      if (!esObjeto(p) || !textoNoVacio(p.titulo) || !textoNoVacio(p.texto)) errores.push(`guia.pasos[${i}]: exige titulo y texto`);
      else claves(p, ['titulo', 'texto'], `guia.pasos[${i}]`, errores);
    });
    if (estado === 'aprobado') {
      if (!textoNoVacio(guia.aviso)) errores.push('guia: aprobada exige aviso');
      if (pasos.length !== PASOS_GUIA) errores.push(`guia: aprobada exige exactamente ${PASOS_GUIA} pasos`);
      if (!textoNoVacio(guia.notaPiloto)) errores.push('guia: aprobada exige nota del piloto');
    }
    if (estado === 'pendiente' && (guia.aviso !== undefined || pasos.length > 0 || guia.notaPiloto !== undefined)) {
      errores.push('guia: pendiente no lleva texto');
    }
  }

  if (errores.length > 0) return { ok: false, errores };
  return { ok: true, contenido: entrada as unknown as ContenidoPublico };
}

/** Valida y devuelve el contenido, o lanza con todos los errores (sin datos sensibles). */
export function exigirContenidoValido(entrada: unknown): ContenidoPublico {
  const r = validarContenido(entrada);
  if (!r.ok) throw new Error(`Contenido publico invalido: ${r.errores.join('; ')}`);
  return r.contenido;
}
