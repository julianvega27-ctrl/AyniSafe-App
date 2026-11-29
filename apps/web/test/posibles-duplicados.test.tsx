import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import axe from 'axe-core';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { api, type AtencionOperador, type ResumenIncidente, type SugerenciaDuplicado } from '../src/api/cliente';
import { textoCercania } from '../src/paginas/incidentes/PosiblesDuplicados';
import { instalarApi, json, operador, renderizarApp, servidorFalso, type Falsa, type Llamada } from './api-falsa';

/** consolidacion-analisis, tareas 4.1 y 4.2: posibles duplicados en el resumen del operador (RF13). */
afterEach(() => vi.restoreAllMocks());

const ID = '00000000-0000-4000-8000-000000000001';
const OTRO = '00000000-0000-4000-8000-000000000002';
const SID = '00000000-0000-4000-8000-0000000000aa';
const RUTA = `/panel/operador/incidentes/${ID}`;
const SUGERENCIAS = `/api/v1/operador/incidentes/${ID}/posibles-duplicados`;
const DESCARTAR = `${SUGERENCIAS}/${SID}/descartar`;
const VINCULO = `/api/v1/operador/incidentes/${ID}/vinculo`;
const MOTIVO = 'Son dos hechos distintos en la cuadra';

const atencion = (extra: Partial<AtencionOperador> = {}): AtencionOperador => ({
  responsable: { asignado: true, esUsted: true, automatica: false, nombre: 'Omar Quispe', desde: '2026-11-26T10:05:00.000Z' },
  institucionesConResponsable: ['pnp'],
  accionesPermitidas: ['iniciar_atencion', 'descartar', 'verificar', 'vincular', 'priorizar'],
  historial: [],
  ...extra,
});

const resumen = (extra: Partial<ResumenIncidente> = {}): ResumenIncidente => ({
  id: ID,
  referencia: 'INC-AAAA1-BBBBB',
  categoria: { id: 'robo', nombre: 'Robo' },
  distrito: { id: 'DIS-01', nombre: 'Ayacucho' },
  estado: 'EN_REVISION',
  registradoEn: '2026-11-26T10:00:00.000Z',
  papel: 'principal',
  condicionMedicaPorConfirmar: false,
  verificacion: 'SIN_VERIFICAR',
  resultado: null,
  responsable: { asignado: true, esUsted: true },
  vinculado: false,
  prioridad: 'ALTA',
  prioridadOrigen: 'propuesta',
  descripcion: 'Me arrebataron el celular',
  ocurrencia: { modo: 'ahora', instante: '2026-11-26T09:58:00.000Z' },
  territorio: { estado: 'resuelto', distrito: { id: 'DIS-01', nombre: 'Ayacucho' } },
  respuestasCiudadano: { heridos: null, atencionMedica: null },
  condicionMedica: null,
  accesoSanitario: false,
  otrasInstituciones: [],
  evidencias: [],
  atencion: atencion(),
  ...extra,
});

const SUGERENCIA: SugerenciaDuplicado = {
  id: SID,
  incidente: {
    id: OTRO,
    referencia: 'INC-CCCC2-DDDDD',
    categoria: { id: 'robo', nombre: 'Robo' },
    distrito: { id: 'DIS-01', nombre: 'Ayacucho' },
    estado: 'EN_REVISION',
    registradoEn: '2026-11-26T10:30:00.000Z',
  },
  distanciaM: 120,
  diferenciaMin: 40,
};

function montar(o: {
  resumenes?: ResumenIncidente[];
  sugerencias?: (l: Llamada, n: number) => Falsa;
  descartar?: (l: Llamada) => Falsa;
  vincular?: (l: Llamada) => Falsa;
}) {
  const s = servidorFalso({ sesion: operador });
  const resumenes = o.resumenes ?? [resumen()];
  let i = 0;
  let n = 0;
  return instalarApi((l) => {
    if (l.ruta === SUGERENCIAS) return (o.sugerencias ?? (() => json(200, { sugerencias: [SUGERENCIA] })))(l, n++);
    if (l.metodo === 'POST' && l.ruta === DESCARTAR) return (o.descartar ?? (() => json(200, { descartada: true })))(l);
    if (l.metodo === 'POST' && l.ruta === VINCULO) return (o.vincular ?? (() => json(200, { vinculado: true })))(l);
    if (l.ruta === `/api/v1/operador/incidentes/${ID}`) return json(200, resumenes[Math.min(i++, resumenes.length - 1)]);
    if (l.ruta === '/api/v1/publico/categorias') return json(200, { categorias: [] });
    if (l.ruta.startsWith('/api/v1/operador/incidentes')) return json(200, { elementos: [], siguiente: null });
    return s.manejador(l);
  });
}

const bloque = () => screen.findByRole('region', { name: 'Posibles duplicados' });

async function abrirDescarte() {
  renderizarApp(RUTA);
  const b = await bloque();
  await userEvent.click(await within(b).findByRole('button', { name: 'No es el mismo hecho' }));
  return screen.findByRole('dialog');
}

describe('cliente de posibles duplicados', () => {
  it('consulta y descarta con las rutas del contrato', async () => {
    const { llamadas } = instalarApi((l) =>
      l.metodo === 'GET' ? json(200, { sugerencias: [SUGERENCIA] }) : json(200, { descartada: true }),
    );
    expect(await api.posiblesDuplicados(ID)).toEqual({ tipo: 'ok', datos: { sugerencias: [SUGERENCIA] } });
    expect(await api.descartarSugerencia(ID, SID, MOTIVO)).toMatchObject({ tipo: 'ok' });
    expect(llamadas.map((l) => [l.metodo, l.ruta, l.cuerpo])).toEqual([
      ['GET', SUGERENCIAS, undefined],
      ['POST', DESCARTAR, { motivo: MOTIVO }],
    ]);
  });

  it('describe la cercania con distancia y tiempo', () => {
    expect(textoCercania({ distanciaM: 120, diferenciaMin: 40 })).toBe('a 120 m · 40 min de diferencia');
    expect(textoCercania({ distanciaM: 0, diferenciaMin: 65 })).toBe('a 0 m · 1 h 5 min de diferencia');
    expect(textoCercania({ distanciaM: 300, diferenciaMin: 120 })).toBe('a 300 m · 2 h de diferencia');
  });
});

describe('posibles duplicados en el resumen', () => {
  it('muestra la sugerencia con enlace al otro caso, distancia y diferencia', async () => {
    montar({});
    renderizarApp(RUTA);
    const b = await bloque();
    const enlace = await within(b).findByRole('link', { name: 'INC-CCCC2-DDDDD' });
    expect(enlace).toHaveAttribute('href', `/panel/operador/incidentes/${OTRO}`);
    expect(within(b).getByText(/a 120 m · 40 min de diferencia/)).toBeInTheDocument();
    expect(within(b).getByRole('button', { name: 'Vincular a este caso' })).toBeInTheDocument();
  });

  it('sin sugerencias lo indica', async () => {
    montar({ sugerencias: () => json(200, { sugerencias: [] }) });
    renderizarApp(RUTA);
    expect(await within(await bloque()).findByText('Sin posibles duplicados.')).toBeInTheDocument();
  });

  it('un fallo de la consulta ofrece reintentar y no impide ver ni atender el resumen', async () => {
    montar({ sugerencias: (_l, n) => (n === 0 ? json(503, { error: { code: 'SERVICE_UNAVAILABLE' } }) : json(200, { sugerencias: [SUGERENCIA] })) });
    renderizarApp(RUTA);
    const b = await bloque();
    await userEvent.click(await within(b).findByRole('button', { name: 'Reintentar' }));
    expect(await within(b).findByRole('link', { name: 'INC-CCCC2-DDDDD' })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Responsable y estado' })).toBeInTheDocument();
    expect(screen.getByText('Me arrebataron el celular')).toBeInTheDocument();
  });

  it('sin la accion vincular (apoyo, cerrado o vinculado) se muestra sin acciones', async () => {
    montar({ resumenes: [resumen({ papel: 'simultanea', atencion: atencion({ accionesPermitidas: [] }) })] });
    renderizarApp(RUTA);
    const b = await bloque();
    await within(b).findByRole('link', { name: 'INC-CCCC2-DDDDD' });
    expect(within(b).queryByRole('button', { name: 'Vincular a este caso' })).not.toBeInTheDocument();
    expect(within(b).queryByRole('button', { name: 'No es el mismo hecho' })).not.toBeInTheDocument();
  });

  it('vincular abre el dialogo existente con la referencia completada y usa la vinculacion', async () => {
    const vinculado = resumen({ vinculado: true, atencion: atencion({ accionesPermitidas: [] }) });
    const { llamadas } = montar({
      resumenes: [resumen(), vinculado],
      sugerencias: (_l, n) => json(200, { sugerencias: n === 0 ? [SUGERENCIA] : [] }),
    });
    renderizarApp(RUTA);
    await userEvent.click(await within(await bloque()).findByRole('button', { name: 'Vincular a este caso' }));
    const dialogo = await screen.findByRole('dialog');
    expect(within(dialogo).getByLabelText('Referencia del incidente principal')).toHaveValue('INC-CCCC2-DDDDD');
    await userEvent.type(within(dialogo).getByLabelText('Motivo'), 'Mismo hecho reportado dos veces');
    await userEvent.click(within(dialogo).getByRole('button', { name: 'Vincular' }));
    expect(await screen.findByText('Incidente vinculado. Se atenderá desde el incidente principal.')).toBeInTheDocument();
    expect(llamadas.filter((l) => l.metodo === 'POST').map((l) => [l.ruta, l.cuerpo])).toEqual([
      [VINCULO, { referenciaPrincipal: 'INC-CCCC2-DDDDD', motivo: 'Mismo hecho reportado dos veces' }],
    ]);
    expect(await within(await bloque()).findByText('Sin posibles duplicados.')).toBeInTheDocument();
  });

  it('descartar envia una sola solicitud, avisa y la sugerencia desaparece', async () => {
    const { llamadas } = montar({});
    const dialogo = await abrirDescarte();
    await userEvent.type(within(dialogo).getByLabelText('Motivo'), MOTIVO);
    await userEvent.click(within(dialogo).getByRole('button', { name: 'Descartar sugerencia' }));
    const b = await bloque();
    expect(await within(b).findByText('Sugerencia descartada: INC-CCCC2-DDDDD no es el mismo hecho.')).toBeInTheDocument();
    expect(within(b).queryByRole('link', { name: 'INC-CCCC2-DDDDD' })).not.toBeInTheDocument();
    expect(within(b).getByText('Sin posibles duplicados.')).toBeInTheDocument();
    expect(llamadas.filter((l) => l.metodo === 'POST').map((l) => [l.ruta, l.cuerpo])).toEqual([[DESCARTAR, { motivo: MOTIVO }]]);
  });

  it('valida el motivo en el cliente sin enviar', async () => {
    const { llamadas } = montar({});
    const dialogo = await abrirDescarte();
    await userEvent.type(within(dialogo).getByLabelText('Motivo'), 'corto');
    await userEvent.click(within(dialogo).getByRole('button', { name: 'Descartar sugerencia' }));
    expect(within(dialogo).getByText('Escribe un motivo de 10 a 500 caracteres.')).toBeInTheDocument();
    expect(llamadas.some((l) => l.metodo === 'POST')).toBe(false);
  });

  it.each([
    [400, { error: { code: 'VALIDATION_ERROR', fields: { motivo: 'El motivo no es válido.' } } }, 'El motivo no es válido.'],
    [403, { error: { code: 'NO_RESPONSABLE' } }, 'Solo el responsable de la institución principal puede descartar la sugerencia.'],
    [409, { error: { code: 'SUGERENCIA_NO_PENDIENTE' } }, 'La sugerencia ya fue revisada o dejó de aplicar. Recarga el caso.'],
  ])('un %i se explica en el dialogo, conserva el motivo y no cambia el bloque', async (estado, cuerpo, texto) => {
    montar({ descartar: () => json(estado, cuerpo) });
    const dialogo = await abrirDescarte();
    await userEvent.type(within(dialogo).getByLabelText('Motivo'), MOTIVO);
    await userEvent.click(within(dialogo).getByRole('button', { name: 'Descartar sugerencia' }));
    expect(await within(dialogo).findByText(texto)).toBeInTheDocument();
    expect(within(dialogo).getByLabelText('Motivo')).toHaveValue(MOTIVO);
    expect(within(await bloque()).getByRole('link', { name: 'INC-CCCC2-DDDDD', hidden: true })).toBeInTheDocument();
  });

  it('con teclado: el resultado se anuncia y el foco queda en el bloque, sin violaciones de axe', async () => {
    montar({});
    const dialogo = await abrirDescarte();
    const r = await axe.run(dialogo, { rules: { 'color-contrast': { enabled: false }, region: { enabled: false } }, resultTypes: ['violations'] });
    expect(r.violations.map((v) => v.id)).toEqual([]);
    within(dialogo).getByLabelText('Motivo').focus();
    await userEvent.keyboard(MOTIVO);
    await userEvent.keyboard('{Enter}');
    const b = await bloque();
    const anuncios = await within(b).findAllByRole('status');
    expect(anuncios.some((e) => /Sugerencia descartada/.test(e.textContent ?? ''))).toBe(true);
    await vi.waitFor(() => expect(document.activeElement).toBe(b));
    const rb = await axe.run(b, { rules: { 'color-contrast': { enabled: false }, region: { enabled: false } }, resultTypes: ['violations'] });
    expect(rb.violations.map((v) => v.id)).toEqual([]);
  });
});
