import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import axe from 'axe-core';
import { describe, expect, it } from 'vitest';
import type { ResumenIncidente } from '../src/api/cliente';
import { instalarApi, json, operador, renderizarApp, servidorFalso, type Falsa, type Llamada } from './api-falsa';

/** consolidacion-telefono-contacto, tarea 3.1: fila «Teléfono del informante» en los datos del incidente. */
const ID = '00000000-0000-4000-8000-000000000001';
const RUTA = `/panel/operador/incidentes/${ID}`;
const TEL = '987654321';

const resumen = (cambios: Partial<ResumenIncidente> = {}): ResumenIncidente => ({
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
  prioridad: 'SIN_EVALUAR',
  prioridadOrigen: null,
  descripcion: 'Me robaron el celular',
  ocurrencia: { modo: 'ahora', instante: '2026-11-26T09:58:00.000Z' },
  territorio: { estado: 'resuelto', distrito: { id: 'DIS-01', nombre: 'Ayacucho' } },
  respuestasCiudadano: { heridos: null, atencionMedica: null },
  condicionMedica: null,
  accesoSanitario: false,
  otrasInstituciones: [],
  evidencias: [],
  atencion: null,
  ...cambios,
});

function montar(r: ResumenIncidente, contacto: () => Falsa = () => json(200, { modalidad: 'invitado', telefono: TEL, motivo: null })) {
  const s = servidorFalso({ sesion: operador });
  return instalarApi((l: Llamada) => {
    if (l.ruta === `/api/v1/operador/incidentes/${ID}/contacto`) return contacto();
    if (l.ruta === `/api/v1/operador/incidentes/${ID}`) return json(200, r);
    return s.manejador(l);
  });
}

/** La fila vive en los datos principales del incidente (lista .kv de la tarjeta del resumen). */
const datos = async () => (await screen.findByRole('heading', { name: 'Robo' })).closest('section')!;
const consultas = (llamadas: Llamada[]) => llamadas.filter((l) => l.ruta.endsWith('/contacto')).length;
const mostrar = (s: HTMLElement) => within(s).getByRole('button', { name: 'Mostrar teléfono del informante' });
const ocultar = (s: HTMLElement) => within(s).getByRole('button', { name: 'Ocultar teléfono del informante' });

describe('teléfono del informante en los datos del incidente', () => {
  it('aparece enmascarado en la tarjeta principal; Mostrar consulta y Ocultar lo descarta', async () => {
    const { llamadas } = montar(resumen());
    renderizarApp(RUTA);
    const s = await datos();
    expect(within(s).getByText('Teléfono del informante').tagName).toBe('DT');
    expect(within(s).getByText('••• ••• •••')).toBeInTheDocument();
    expect(within(s).queryByText(TEL)).not.toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Teléfono de contacto' })).not.toBeInTheDocument();
    expect(consultas(llamadas)).toBe(0);
    expect(mostrar(s)).toHaveAttribute('aria-pressed', 'false');

    await userEvent.click(mostrar(s));
    expect(await within(s).findByText(TEL)).toBeInTheDocument();
    expect(within(s).getByText('reportó como invitado · consulta registrada')).toBeInTheDocument();
    expect(ocultar(s)).toHaveAttribute('aria-pressed', 'true');

    // El control va primero en su fila y no cambia de nodo: el valor a su derecha no lo desplaza.
    const control = ocultar(s);
    expect(control.parentElement?.firstElementChild).toBe(control);
    expect(control.parentElement).toHaveClass('kv-accion');
    await userEvent.click(ocultar(s));
    expect(mostrar(s)).toBe(control);
    expect(within(s).queryByText(TEL)).not.toBeInTheDocument();
    expect(within(s).getByText('••• ••• •••')).toBeInTheDocument();
    await userEvent.click(mostrar(s));
    expect(await within(s).findByText(TEL)).toBeInTheDocument();
    expect(consultas(llamadas)).toBe(2);
    expect(window.localStorage.length + window.sessionStorage.length).toBe(0);
    expect(window.location.href).not.toContain(TEL);
  });

  it('no_compartido: indica que no autorizó compartirlo, sin número', async () => {
    montar(resumen(), () => json(200, { modalidad: 'cuenta', telefono: null, motivo: 'no_compartido' }));
    renderizarApp(RUTA);
    const s = await datos();
    await userEvent.click(mostrar(s));
    expect(await within(s).findByText('Sin teléfono: reportó con su cuenta y no autorizó compartirlo.')).toBeInTheDocument();
  });

  for (const [caso, cambios] of [
    ['institución de apoyo', { papel: 'simultanea' }],
    ['otro operador de la principal', { responsable: { asignado: true, esUsted: false } }],
    ['caso cerrado', { estado: 'CERRADO', resultado: 'ATENDIDO' }],
    ['duplicado vinculado', { vinculado: true }],
  ] as const) {
    it(`${caso}: sin fila ni consulta del contacto`, async () => {
      const { llamadas } = montar(resumen(cambios as Partial<ResumenIncidente>));
      renderizarApp(RUTA);
      const s = await datos();
      expect(within(s).queryByText('Teléfono del informante')).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: /teléfono del informante/ })).not.toBeInTheDocument();
      expect(consultas(llamadas)).toBe(0);
    });
  }

  it('403 y 503: mensaje con texto e icono, sin número y sin ocultar el resumen', async () => {
    let respuesta: Falsa = json(403, { error: { code: 'CONTACTO_RESTRINGIDO', message: 'x', motivo: 'no_responsable', requestId: 'r' } });
    montar(resumen(), () => respuesta);
    renderizarApp(RUTA);
    const s = await datos();
    await userEvent.click(mostrar(s));
    expect(await within(s).findByText(/Ya no eres el responsable de la principal/)).toBeInTheDocument();
    respuesta = json(503, { error: { code: 'SERVICE_UNAVAILABLE', message: 'x', requestId: 'r' } });
    await userEvent.click(mostrar(s));
    expect(await within(s).findByText(/No pudimos consultar el teléfono/)).toBeInTheDocument();
    expect(within(s).queryByText(TEL)).not.toBeInTheDocument();
    expect(screen.getByText('Me robaron el celular')).toBeInTheDocument();
  });

  it('con teclado: el foco queda en el control, el número se anuncia y axe no tiene infracciones', async () => {
    montar(resumen());
    const { container } = renderizarApp(RUTA);
    const s = await datos();
    mostrar(s).focus();
    await userEvent.keyboard('{Enter}');
    const numero = await within(s).findByText(TEL);
    expect(numero.closest('[aria-live="polite"]')).not.toBeNull();
    expect(document.activeElement).toBe(ocultar(s));
    const r = await axe.run(container, { rules: { 'color-contrast': { enabled: false }, region: { enabled: false } }, resultTypes: ['violations'] });
    expect(r.violations.map((v) => v.id)).toEqual([]);
  });
});
