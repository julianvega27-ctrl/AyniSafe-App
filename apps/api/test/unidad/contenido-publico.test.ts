import { expectConContexto } from '../expect-contexto';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from '@jest/globals';
import { validarContenido } from '../../src/modules/consultas/dominio/contenido';
import { crearModuloConsultas } from '../../src/modules/consultas';

const RUTA_FUENTE = resolve(__dirname, '../../src/modules/consultas/contenido/contenido-publico.json');
const fuente = JSON.parse(readFileSync(RUTA_FUENTE, 'utf8')) as Record<string, any>;
const copia = (): Record<string, any> => structuredClone(fuente);

/**
 * Huella del contenido por version. Si el contenido cambia, hay que subir `version` y registrar
 * aqui la huella nueva: un cambio sin nueva version falla esta prueba.
 */
const HUELLAS_POR_VERSION: Record<number, string> = {
  1: '550c4caffe4ee3f77b7c0f56f811c849',
  2: '032d1987ca9fa2224557c66cded418b2',
  // Consolidacion (29/11/2026): funcionamiento y privacidad describen las capacidades de P4-P8.
  3: '424062f39efc269016beed6e23c87c27',
  // consolidacion-telefono-contacto: el responsable de la principal ve el telefono, con auditoria.
  4: 'c2728553eed62ff6f13d9a942244c598',
  // consolidacion-conservacion: plazos aplicados, texto aprobado por el responsable el 30/11/2026.
  5: '22025654aa1a808b347c8eb3fa673024',
  // portada-pasos-emergencia: seccion guia (aviso, 4 pasos y nota del piloto) aprobada el 01/12/2026.
  6: '5115aef39f33f9c56cc62ff5799d63c6',
  // portada-landing-descarga-apk: terminos y condiciones y privacidad ampliada (formulario, panel, derechos).
  7: 'b76a97858d1ee2c549cd8e02a9cbb121',
  // asistente-redaccion-reporte (08/12/2026): seccion del asistente de redaccion, inactivo en la version publica (ADR-012, opcion D).
  8: 'e68dd015cb8af30ec6c03edfbbaea2dd',
  // ajustes-ui-ux-movil (12/12/2026): contenido estructurado de «Conoce AyniSafe» (pasos, destinatario, mapa, importante, enlaces); se conserva funcionamiento.
  9: 'a11c531a9efb3b5a44759f930a288eab',
  // despliegue-aws (13/12/2026): privacidad del asistente activo en produccion (ADR-012, opcion E) con su aviso.
  10: 'f9ceff68fc0f5e58e105e92d081be5a8',
};

function huella(): string {
  // Sobre el JSON normalizado: no depende de espacios ni de finales de linea.
  return createHash('sha256').update(JSON.stringify(fuente)).digest('hex').slice(0, 32);
}

describe('fuente de contenido publico', () => {
  it('cumple el esquema', () => {
    const r = validarContenido(fuente);
    expect(r).toMatchObject({ ok: true });
  });

  it('no publica contactos ni numeros: lista vacia y estado pendiente', () => {
    expect(fuente.contactos).toEqual({ estado: 'pendiente', items: [] });
    expect(JSON.stringify(fuente)).not.toMatch(/\b105\b|\b911\b|\b116\b|\b115\b|\b100\b/);
  });

  it('el contenido no cambia sin subir la version (huella registrada)', () => {
    const esperada = HUELLAS_POR_VERSION[fuente.version];
    // Primera ejecucion: imprime la huella para registrarla. Despues debe coincidir.
    expectConContexto(esperada, `Registra la huella de la version ${fuente.version}: ${huella()}`).toBeDefined();
    expect(huella()).toBe(esperada);
  });

  it('alcance del piloto: pendiente y sin texto; la version es posterior a la 1', () => {
    expect(fuente.piloto).toEqual({ estado: 'pendiente' });
    expect(fuente.version).toBeGreaterThanOrEqual(2);
  });

  it('piloto: pendiente sin texto es valido; aprobado sin texto y pendiente con texto no lo son', () => {
    const ok = copia();
    expect(validarContenido(ok)).toMatchObject({ ok: true });
    const aprobadaSinTexto = copia();
    aprobadaSinTexto.piloto = { estado: 'aprobado' };
    expect(validarContenido(aprobadaSinTexto)).toMatchObject({ ok: false });
    const pendienteConTexto = copia();
    pendienteConTexto.piloto = { estado: 'pendiente', texto: 'texto no aprobado' };
    expect(validarContenido(pendienteConTexto)).toMatchObject({ ok: false });
    const sinSeccion = copia();
    delete sinSeccion.piloto;
    expect(validarContenido(sinSeccion)).toMatchObject({ ok: false });
    const aprobadaConTexto = copia();
    aprobadaConTexto.piloto = { estado: 'aprobado', texto: 'Alcance aprobado por el equipo.' };
    expect(validarContenido(aprobadaConTexto)).toMatchObject({ ok: true });
  });

  it('el arranque falla con una fuente invalida y el mensaje no incluye el contenido', () => {
    const mala = copia();
    mala.contactos = { estado: 'aprobado', items: [{ institucion: 'X', numero: '105' }] };
    expect(() => crearModuloConsultas(mala)).toThrow(/Contenido publico invalido/);
    try {
      crearModuloConsultas(mala);
    } catch (e) {
      expect((e as Error).message).not.toContain('"institucion"');
    }
  });
});

describe('validarContenido', () => {
  const errores = (c: unknown): string[] => {
    const r = validarContenido(c);
    return r.ok ? [] : [...r.errores];
  };

  it('un contacto sin fuente o sin fecha de verificacion invalida la fuente', () => {
    const completo = { institucion: 'PNP', numero: '105', cobertura: 'Ayacucho', fuente: 'Directorio oficial', verificadoAt: '2026-11-01' };
    const c1 = copia();
    c1.contactos = { estado: 'aprobado', items: [completo] };
    expect(errores(c1)).toEqual([]);
    for (const falta of ['fuente', 'verificadoAt', 'cobertura', 'institucion', 'numero']) {
      const c = copia();
      const item = { ...completo } as Record<string, unknown>;
      delete item[falta];
      c.contactos = { estado: 'aprobado', items: [item] };
      expectConContexto(errores(c).length, falta).toBeGreaterThan(0);
    }
    const c2 = copia();
    c2.contactos = { estado: 'aprobado', items: [{ ...completo, verificadoAt: '01/11/2026' }] };
    expect(errores(c2).length).toBeGreaterThan(0);
  });

  it('seccion pendiente sin texto; pendiente con texto y aprobada sin texto son invalidas', () => {
    const ok = copia();
    ok.privacidad = { estado: 'pendiente' };
    expect(errores(ok)).toEqual([]);
    const conTexto = copia();
    conTexto.privacidad = { estado: 'pendiente', secciones: [{ titulo: 'a', texto: 'b' }] };
    expect(errores(conTexto).length).toBeGreaterThan(0);
    const sinTexto = copia();
    sinTexto.privacidad = { estado: 'aprobado' };
    expect(errores(sinTexto).length).toBeGreaterThan(0);
    const appVacia = copia();
    appVacia.app = { estado: 'aprobado', finalidad: 'x' };
    expect(errores(appVacia).length).toBeGreaterThan(0);
    const devs = copia();
    devs.desarrolladores = { estado: 'aprobado', personas: [] };
    expect(errores(devs).length).toBeGreaterThan(0);
  });

  // ajustes-ui-ux-movil: contenido estructurado de «Conoce AyniSafe» (todo junto, sin textos vacios, sin romper funcionamiento).
  it('app estructurada: valida, conserva funcionamiento y rechaza pasos, viñetas o enlaces incompletos', () => {
    const ok = copia();
    expect(errores(ok)).toEqual([]);
    expect(typeof ok.app.funcionamiento).toBe('string');
    expect(ok.app.pasos).toHaveLength(4);
    const sinEstructura = copia();
    for (const k of ['pasos', 'destinatario', 'mapa', 'importante', 'enlaces']) delete sinEstructura.app[k];
    expect(errores(sinEstructura)).toEqual([]); // cliente anterior: solo finalidad y funcionamiento
    const tresPasos = copia();
    tresPasos.app.pasos = tresPasos.app.pasos.slice(0, 3);
    expect(errores(tresPasos).length).toBeGreaterThan(0);
    const pasoVacio = copia();
    pasoVacio.app.pasos[1] = { titulo: 'Marca el lugar', texto: ' ' };
    expect(errores(pasoVacio).length).toBeGreaterThan(0);
    const vinietaVacia = copia();
    vinietaVacia.app.importante = ['Ok', ''];
    expect(errores(vinietaVacia).length).toBeGreaterThan(0);
    const sinViniietas = copia();
    sinViniietas.app.importante = [];
    expect(errores(sinViniietas).length).toBeGreaterThan(0);
    const faltaDestinatario = copia();
    delete faltaDestinatario.app.destinatario;
    expect(errores(faltaDestinatario).length).toBeGreaterThan(0);
    const enlaceIncompleto = copia();
    enlaceIncompleto.app.enlaces = { privacidad: 'Cómo cuidamos tu información' };
    expect(errores(enlaceIncompleto).length).toBeGreaterThan(0);
    const pendienteConEstructura = copia();
    pendienteConEstructura.app = { estado: 'pendiente', pasos: ok.app.pasos };
    expect(errores(pendienteConEstructura).length).toBeGreaterThan(0);
  });

  it('el contenido estructurado no promete atencion ni participacion confirmada de instituciones', () => {
    const texto = JSON.stringify([fuente.app.pasos, fuente.app.destinatario, fuente.app.mapa, fuente.app.importante]);
    expect(texto).not.toMatch(/ya participan|te atender[eé]mos|garantizamos|ayuda en camino/i);
    expect(fuente.app.importante.join(' ')).toContain('no garantiza');
    expect(fuente.app.importante.join(' ')).toContain('no despacha emergencias');
  });

  // portada-pasos-emergencia: guia con aprobacion propia; aprobada exige aviso, 4 pasos y nota del piloto.
  it('guia: aprobada valida; tres pasos, paso vacio, sin aviso o sin nota la invalidan', () => {
    const guia = {
      estado: 'aprobado',
      aviso: 'Aviso',
      pasos: [1, 2, 3, 4].map((n) => ({ titulo: `Paso ${n}`, texto: `Texto ${n}` })),
      notaPiloto: 'Nota',
    };
    const ok = copia();
    ok.guia = guia;
    expect(errores(ok)).toEqual([]);
    const tres = copia();
    tres.guia = { ...guia, pasos: guia.pasos.slice(0, 3) };
    expect(errores(tres)).toContain('guia: aprobada exige exactamente 4 pasos');
    const vacio = copia();
    vacio.guia = { ...guia, pasos: [...guia.pasos.slice(0, 3), { titulo: 'Paso 4', texto: ' ' }] };
    expect(errores(vacio)).toContain('guia.pasos[3]: exige titulo y texto');
    const sinAviso = copia();
    sinAviso.guia = { ...guia, aviso: undefined };
    expect(errores(sinAviso)).toContain('guia: aprobada exige aviso');
    const sinNota = copia();
    sinNota.guia = { ...guia, notaPiloto: '' };
    expect(errores(sinNota)).toContain('guia: aprobada exige nota del piloto');
  });

  it('terminos: aprobados con secciones; pendiente con texto, aprobados sin texto o ausentes son invalidos', () => {
    expect(fuente.terminos.estado).toBe('aprobado');
    const pendiente = copia();
    pendiente.terminos = { estado: 'pendiente' };
    expect(errores(pendiente)).toEqual([]);
    const conTexto = copia();
    conTexto.terminos = { estado: 'pendiente', secciones: [{ titulo: 'a', texto: 'b' }] };
    expect(errores(conTexto)).toContain('terminos: pendiente no lleva texto');
    const sinTexto = copia();
    sinTexto.terminos = { estado: 'aprobado' };
    expect(errores(sinTexto)).toContain('terminos: aprobada exige al menos una seccion con texto');
    const ausente = copia();
    delete ausente.terminos;
    expect(errores(ausente)).toContain('terminos: obligatoria');
  });

  it('guia: pendiente sin texto es valida; pendiente con texto o ausente no lo son', () => {
    const pendiente = copia();
    pendiente.guia = { estado: 'pendiente' };
    expect(errores(pendiente)).toEqual([]);
    const conTexto = copia();
    conTexto.guia = { estado: 'pendiente', aviso: 'Aviso' };
    expect(errores(conTexto)).toContain('guia: pendiente no lleva texto');
    const ausente = copia();
    delete ausente.guia;
    expect(errores(ausente)).toContain('guia: obligatoria');
  });

  it('exige version entera >= 1, fecha valida y rechaza campos desconocidos', () => {
    for (const cambio of [{ version: 0 }, { version: 1.5 }, { version: '1' }, { actualizadoAt: '2026-13-40' }, { extra: 1 }]) {
      expect(errores({ ...copia(), ...cambio }).length).toBeGreaterThan(0);
    }
    const sinVersion = copia();
    delete sinVersion.version;
    expect(errores(sinVersion).length).toBeGreaterThan(0);
    expect(errores(null).length).toBeGreaterThan(0);
  });
});
