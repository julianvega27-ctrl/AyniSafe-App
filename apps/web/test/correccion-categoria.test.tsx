import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import axe from 'axe-core';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { AtencionOperador, CategoriaCatalogo, ResumenIncidente } from '../src/api/cliente';
import { instalarApi, json, operador, renderizarApp, servidorFalso, type Llamada } from './api-falsa';

/** consolidacion-categoria, tarea 3.1: corregir la categoría desde el control del caso (RF11). */
afterEach(() => vi.restoreAllMocks());

const ID = '00000000-0000-4000-8000-000000000001';
const RUTA = `/panel/operador/incidentes/${ID}`;
const CORREGIR = `/api/v1/operador/incidentes/${ID}/categoria`;
const MOTIVO = 'El ciudadano describe un asalto con amenaza';

const CATEGORIAS: CategoriaCatalogo[] = [
  { id: 'robo', nombre: 'Robo', orden: 1, activa: true },
  { id: 'asalto', nombre: 'Asalto', orden: 2, activa: true },
  { id: 'incendio', nombre: 'Incendio', orden: 3, activa: true },
  { id: 'acoso', nombre: 'Acoso', orden: 4, activa: false },
];

const atencion = (extra: Partial<AtencionOperador> = {}): AtencionOperador => ({
  responsable: { asignado: true, esUsted: true, automatica: false, nombre: 'Omar Quispe', desde: '2026-11-26T10:05:00.000Z' },
  institucionesConResponsable: ['pnp'],
  accionesPermitidas: ['iniciar_atencion', 'descartar', 'verificar', 'vincular', 'priorizar', 'corregir_categoria'],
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

const CORREGIDO = resumen({
  categoria: { id: 'asalto', nombre: 'Asalto' },
  atencion: atencion({
    historial: [
      { accion: 'categoria', institucion: 'pnp', actorTipo: 'operador', valorAnterior: 'robo', valorNuevo: 'asalto', motivo: MOTIVO, instante: '2026-11-26T10:10:00.000Z' },
    ],
  }),
});

function montar(resumenes: ResumenIncidente[], corregir: (l: Llamada) => ReturnType<typeof json>) {
  const s = servidorFalso({ sesion: operador });
  let i = 0;
  return instalarApi((l) => {
    if (l.metodo === 'POST' && l.ruta === CORREGIR) return corregir(l);
    if (l.ruta === `/api/v1/operador/incidentes/${ID}`) return json(200, resumenes[Math.min(i++, resumenes.length - 1)]);
    if (l.ruta === '/api/v1/publico/categorias') return json(200, { categorias: CATEGORIAS });
    if (l.ruta.startsWith('/api/v1/operador/incidentes')) return json(200, { elementos: [], siguiente: null });
    return s.manejador(l);
  });
}

const bloque = () => screen.getByRole('region', { name: 'Responsable y estado' });

async function abrirDialogo() {
  renderizarApp(RUTA);
  await userEvent.click(await within(await screen.findByRole('region', { name: 'Responsable y estado' })).findByRole('button', { name: 'Corregir categoría' }));
  return screen.findByRole('dialog');
}

describe('corregir categoría en el control del caso', () => {
  it('envía una sola solicitud, avisa y muestra el resumen y el historial actualizados', async () => {
    const { llamadas } = montar([resumen(), CORREGIDO], () =>
      json(200, { categoria: 'asalto', prioridad: 'ALTA', prioridadOrigen: 'propuesta', conservaAcceso: true }),
    );
    const dialogo = await abrirDialogo();
    expect(within(dialogo).getByText(/Vigente: Robo/)).toBeInTheDocument();
    const selector = within(dialogo).getByLabelText('Categoría correcta');
    // Solo categorías activas y distintas de la vigente.
    expect(within(selector).getAllByRole('option').map((o) => o.textContent)).toEqual(['Elige una categoría', 'Asalto', 'Incendio']);
    await userEvent.selectOptions(selector, 'asalto');
    await userEvent.type(within(dialogo).getByLabelText('Motivo'), MOTIVO);
    await userEvent.click(within(dialogo).getByRole('button', { name: 'Guardar categoría' }));
    expect(await screen.findByText('Categoría corregida: Asalto. Se recalcularon las instituciones que participan.')).toBeInTheDocument();
    expect(llamadas.filter((l) => l.metodo === 'POST').map((l) => [l.ruta, l.cuerpo])).toEqual([[CORREGIR, { categoriaId: 'asalto', motivo: MOTIVO }]]);
    expect(await screen.findByRole('heading', { name: 'Asalto' })).toBeInTheDocument();
    // Ajustes Sprint 2: el historial está en su propia tarjeta.
    expect(await within(screen.getByRole('region', { name: /^Historial operativo/ })).findByText('PNP: categoría Robo → Asalto')).toBeInTheDocument();
  });

  it('valida en el cliente sin enviar', async () => {
    const { llamadas } = montar([resumen()], () => json(500, {}));
    const dialogo = await abrirDialogo();
    await userEvent.click(within(dialogo).getByRole('button', { name: 'Guardar categoría' }));
    expect(within(dialogo).getByText('Elige la categoría correcta.')).toBeInTheDocument();
    expect(within(dialogo).getByText('Escribe un motivo de 10 a 500 caracteres.')).toBeInTheDocument();
    expect(llamadas.some((l) => l.metodo === 'POST')).toBe(false);
  });

  it('si la sede pierde la competencia vuelve a la bandeja con un aviso', async () => {
    montar([resumen()], () => json(200, { categoria: 'incendio', prioridad: 'URGENTE', prioridadOrigen: 'propuesta', conservaAcceso: false }));
    const dialogo = await abrirDialogo();
    await userEvent.selectOptions(within(dialogo).getByLabelText('Categoría correcta'), 'incendio');
    await userEvent.type(within(dialogo).getByLabelText('Motivo'), 'Sale humo de la vivienda');
    await userEvent.click(within(dialogo).getByRole('button', { name: 'Guardar categoría' }));
    expect(await screen.findByRole('heading', { name: 'Incidentes de tu sede' })).toBeInTheDocument();
    expect(screen.getByText('Categoría corregida: Incendio. Tu sede ya no es competente para este caso y dejó de verlo.')).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Responsable y estado' })).not.toBeInTheDocument();
  });

  it.each([
    [409, 'CATEGORIA_SIN_CAMBIO', 'El incidente ya tiene esa categoría.'],
    [403, 'NO_PRINCIPAL', 'Solo la institución principal puede realizar esta acción.'],
  ])('un %i %s se explica en el diálogo y conserva lo escrito', async (estado, code, texto) => {
    montar([resumen()], () => json(estado, { error: { code } }));
    const dialogo = await abrirDialogo();
    await userEvent.selectOptions(within(dialogo).getByLabelText('Categoría correcta'), 'asalto');
    await userEvent.type(within(dialogo).getByLabelText('Motivo'), MOTIVO);
    await userEvent.click(within(dialogo).getByRole('button', { name: 'Guardar categoría' }));
    expect(await within(dialogo).findByText(texto)).toBeInTheDocument();
    expect(within(dialogo).getByLabelText('Motivo')).toHaveValue(MOTIVO);
    expect(within(dialogo).getByLabelText('Categoría correcta')).toHaveValue('asalto');
  });

  it('un 400 marca el campo que devolvió la API', async () => {
    montar([resumen()], () => json(400, { error: { code: 'VALIDATION_ERROR', fields: { categoriaId: 'Elige una categoría válida.' } } }));
    const dialogo = await abrirDialogo();
    await userEvent.selectOptions(within(dialogo).getByLabelText('Categoría correcta'), 'asalto');
    await userEvent.type(within(dialogo).getByLabelText('Motivo'), MOTIVO);
    await userEvent.click(within(dialogo).getByRole('button', { name: 'Guardar categoría' }));
    expect(await within(dialogo).findByText('Elige una categoría válida.')).toBeInTheDocument();
  });

  it('no aparece para apoyo, cerrado ni vinculado (la API no la permite)', async () => {
    montar([resumen({ papel: 'simultanea', atencion: atencion({ accionesPermitidas: [] }) })], () => json(500, {}));
    renderizarApp(RUTA);
    await screen.findByRole('region', { name: 'Responsable y estado' });
    expect(within(bloque()).queryByRole('button', { name: 'Corregir categoría' })).not.toBeInTheDocument();
  });

  it('con teclado y sin violaciones de axe', async () => {
    montar([resumen(), CORREGIDO], () => json(200, { categoria: 'asalto', prioridad: 'ALTA', prioridadOrigen: 'propuesta', conservaAcceso: true }));
    const dialogo = await abrirDialogo();
    const r = await axe.run(dialogo, { rules: { 'color-contrast': { enabled: false }, region: { enabled: false } }, resultTypes: ['violations'] });
    expect(r.violations.map((v) => v.id)).toEqual([]);
    await userEvent.selectOptions(within(dialogo).getByLabelText('Categoría correcta'), 'asalto');
    within(dialogo).getByLabelText('Motivo').focus();
    await userEvent.keyboard(MOTIVO);
    await userEvent.keyboard('{Enter}');
    expect(await screen.findByText(/Categoría corregida: Asalto/)).toBeInTheDocument();
  });
});
