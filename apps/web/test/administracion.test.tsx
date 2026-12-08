import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import axe from 'axe-core';
import { describe, expect, it } from 'vitest';
import type { CategoriaCatalogo, ContactoAdministracion, CuentaCiudadana, ParametrosAlertas, ParametrosDuplicados, ReglasEnrutamiento } from '../src/api/cliente';
import { agruparPorCobertura } from '../src/paginas/administracion/ContactosPanel';
import { admin, instalarApi, json, renderizarApp, servidorFalso, type Falsa, type Llamada } from './api-falsa';

/** Consolidacion 11: secciones Categorias, Reglas, Contactos y Cuentas del panel del administrador. */
const ADM = '/api/v1/administrador';
const MOTIVO = 'Motivo suficiente para el cambio';

function servidor(sobre: (l: Llamada) => Falsa | undefined) {
  const base = servidorFalso({ sesion: admin }).manejador;
  return (l: Llamada): Falsa | Promise<Falsa> => sobre(l) ?? base(l);
}

async function abrir(seccion: string, titulo: string) {
  renderizarApp(`/panel/administrador/${seccion}`);
  await screen.findByRole('heading', { name: titulo, level: 1 });
}

async function escribirMotivo(motivo = MOTIVO) {
  const dialogo = await screen.findByRole('dialog');
  await userEvent.type(within(dialogo).getByLabelText(/^Motivo/), motivo);
  return dialogo;
}

// --- Categorias -----------------------------------------------------------------------------

const categorias = (vandalismoActiva = true): CategoriaCatalogo[] => [
  { id: 'robo', nombre: 'Robo', orden: 14, activa: true },
  { id: 'vandalismo', nombre: 'Vandalismo', orden: 15, activa: vandalismoActiva },
];

/** Abre el calendario de «Fecha de verificación» y elige su primer día; devuelve la fecha elegida (yyyy-mm-dd). */
async function elegirFecha(): Promise<string> {
  await userEvent.click(screen.getByRole('button', { name: /^Fecha de verificación/ }));
  const calendario = await screen.findByRole('dialog', { name: 'Elegir fecha de verificación' });
  const dia = within(calendario).getAllByRole('button', { name: /\d{4}$/ })[0]!;
  const iso = dia.getAttribute('data-dia')!;
  await userEvent.click(dia);
  return iso;
}

describe('Categorías', () => {
  it('desactivar con motivo: la fila queda «Inactiva» y el cambio aparece en el historial', async () => {
    let activa = true;
    const historial: object[] = [];
    const { llamadas } = instalarApi(
      servidor((l) => {
        if (l.ruta === `${ADM}/categorias`) return json(200, { categorias: categorias(activa), historial });
        if (l.ruta === `${ADM}/categorias/vandalismo` && l.metodo === 'PATCH') {
          activa = false;
          historial.unshift({ categoriaId: 'vandalismo', categoria: 'Vandalismo', activa: false, motivo: MOTIVO, actorNombre: 'Ana Torres', creadoEn: '2026-11-29T15:00:00.000Z' });
          return json(200, { categoria: { id: 'vandalismo', nombre: 'Vandalismo', orden: 15, activa: false } });
        }
        return undefined;
      }),
    );
    await abrir('categorias', 'Categorías');
    await userEvent.click(await screen.findByRole('button', { name: 'Desactivar Vandalismo' }));
    const dialogo = await escribirMotivo();
    await userEvent.click(within(dialogo).getByRole('button', { name: 'Desactivar' }));
    expect(await screen.findByText('«Vandalismo» quedó inactiva')).toBeInTheDocument();
    const lista = await screen.findByRole('list', { name: 'Estado de Vandalismo' });
    await waitFor(() => expect(lista).toHaveTextContent('Inactiva'));
    expect(screen.getByRole('list', { name: 'Historial de cambios de categorías' })).toHaveTextContent(MOTIVO);
    const patch = llamadas.find((l) => l.metodo === 'PATCH');
    expect(patch?.cuerpo).toEqual({ activa: false, motivo: MOTIVO });
  });

  it('409 de la ultima activa: el dialogo muestra el mensaje y la fila no cambia', async () => {
    instalarApi(
      servidor((l) => {
        if (l.ruta === `${ADM}/categorias`) return json(200, { categorias: categorias(), historial: [] });
        if (l.metodo === 'PATCH') return json(409, { error: { code: 'ULTIMA_CATEGORIA_ACTIVA' } });
        return undefined;
      }),
    );
    await abrir('categorias', 'Categorías');
    await userEvent.click(await screen.findByRole('button', { name: 'Desactivar Robo' }));
    const dialogo = await escribirMotivo();
    await userEvent.click(within(dialogo).getByRole('button', { name: 'Desactivar' }));
    expect(await within(dialogo).findByText(/única categoría activa/)).toBeInTheDocument();
    expect(screen.getByRole('list', { name: 'Estado de Robo' })).toHaveTextContent('Activa');
  });

  it('teclado: Enter abre el dialogo, Escape lo cierra sin enviar y el foco vuelve al boton', async () => {
    const { llamadas } = instalarApi(servidor((l) => (l.ruta === `${ADM}/categorias` ? json(200, { categorias: categorias(), historial: [] }) : undefined)));
    await abrir('categorias', 'Categorías');
    const boton = await screen.findByRole('button', { name: 'Desactivar Robo' });
    boton.focus();
    await userEvent.keyboard('{Enter}');
    const dialogo = await screen.findByRole('dialog');
    // jsdom no implementa el dialogo modal: se emite el `cancel` que el navegador dispara con Escape.
    dialogo.dispatchEvent(new Event('cancel', { cancelable: true }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(boton).toHaveFocus();
    expect(llamadas.some((l) => l.metodo === 'PATCH')).toBe(false);
  });

  it('tarjetas: resumen del catalogo, disponibilidad en texto e interruptor solo decorativo', async () => {
    instalarApi(servidor((l) => (l.ruta === `${ADM}/categorias` ? json(200, { categorias: categorias(false), historial: [] }) : undefined)));
    await abrir('categorias', 'Categorías');
    const lista = await screen.findByRole('list', { name: 'Categorías' });
    const resumen = screen.getByRole('list', { name: 'Resumen del catálogo' });
    expect(within(resumen).getAllByRole('listitem').map((li) => li.textContent)).toEqual(['2 categorías', '1 activa', '1 inactiva']);
    const vandalismo = screen.getByRole('list', { name: 'Estado de Vandalismo' }).closest('li.categoria-tarjeta')!;
    expect(vandalismo).toHaveClass('categoria-tarjeta--inactiva');
    expect(within(vandalismo as HTMLElement).getByText('No disponible para nuevos reportes.')).toBeInTheDocument();
    const boton = within(vandalismo as HTMLElement).getByRole('button', { name: 'Activar Vandalismo' });
    expect(boton.querySelector('.interruptor')).toHaveAttribute('aria-hidden', 'true');
    expect(screen.queryByRole('switch')).not.toBeInTheDocument();
    const r = await axe.run(lista, { rules: { 'color-contrast': { enabled: false } }, resultTypes: ['violations'] });
    expect(r.violations.map((v) => v.id)).toEqual([]);
  });

  it('motivo corto: se indica junto al campo y no se envia', async () => {
    const { llamadas } = instalarApi(servidor((l) => (l.ruta === `${ADM}/categorias` ? json(200, { categorias: categorias(), historial: [] }) : undefined)));
    await abrir('categorias', 'Categorías');
    await userEvent.click(await screen.findByRole('button', { name: 'Desactivar Robo' }));
    const dialogo = await escribirMotivo('corto');
    await userEvent.click(within(dialogo).getByRole('button', { name: 'Desactivar' }));
    expect(within(dialogo).getByText(/motivo de 10 a 500/)).toBeInTheDocument();
    expect(llamadas.some((l) => l.metodo === 'PATCH')).toBe(false);
  });

  it('403 muestra «No tienes permiso» y 401 lleva al acceso', async () => {
    instalarApi(servidor((l) => (l.ruta === `${ADM}/categorias` ? json(403, { error: { code: 'FORBIDDEN' } }) : undefined)));
    await abrir('categorias', 'Categorías');
    expect(await screen.findByText('No tienes permiso')).toBeInTheDocument();
  });

  it('sesion vencida: una consulta con 401 lleva a /acceso sin datos en pantalla', async () => {
    instalarApi(servidor((l) => (l.ruta === `${ADM}/categorias` ? json(401, { error: { code: 'UNAUTHENTICATED' } }) : undefined)));
    renderizarApp('/panel/administrador/categorias');
    expect(await screen.findByRole('heading', { name: /iniciar sesión|acceso institucional/i })).toBeInTheDocument();
    expect(document.body.textContent).not.toContain('Vandalismo');
  });
});

// --- Reglas ---------------------------------------------------------------------------------

const alertas: ParametrosAlertas = {
  vigente: { version: 'alertas-v1', radioM: 1000, antiguedadH: 24, vigenteDesde: '2026-11-28T00:00:00.000Z', motivo: 'Valor inicial del documento 11 §6', actorNombre: null },
  limites: { radioM: { min: 100, max: 10000 }, antiguedadH: { min: 1, max: 24 } },
  historial: [],
};
const duplicados: ParametrosDuplicados = {
  vigente: { version: 'dup-2026-11-29', mismaCategoria: true, distanciaM: 300, ventanaMin: 120, vigenteDesde: '2026-11-29T00:00:00.000Z', motivo: 'Decisión', actorNombre: null },
  limites: { distanciaM: { min: 100, max: 1000 }, ventanaMin: { min: 30, max: 360 } },
  historial: [],
};
const reglas: ReglasEnrutamiento = {
  matriz: {
    version: 'matriz-09-v1',
    reglas: [
      { categoriaId: 'incendio', categoria: 'Incendio', principal: { id: 'bomberos', nombre: 'Bomberos' }, simultaneas: [], samuSiHeridos: false, accidente: false },
      { categoriaId: 'agresion', categoria: 'Agresión', principal: { id: 'pnp', nombre: 'PNP' }, simultaneas: [], samuSiHeridos: true, accidente: false },
    ],
  },
  prioridad: {
    version: 'prioridad-categoria-v1',
    tabla: [
      { categoriaId: 'incendio', categoria: 'Incendio', prioridad: 'URGENTE' },
      { categoriaId: 'agresion', categoria: 'Agresión', prioridad: 'ALTA' },
    ],
  },
};

function servidorReglas(sobre: (l: Llamada) => Falsa | undefined = () => undefined) {
  return servidor((l) => {
    const especial = sobre(l);
    if (especial) return especial;
    if (l.ruta === `${ADM}/reglas/alertas` && l.metodo === 'GET') return json(200, alertas);
    if (l.ruta === `${ADM}/reglas/duplicados` && l.metodo === 'GET') return json(200, duplicados);
    if (l.ruta === `${ADM}/reglas/enrutamiento`) return json(200, reglas);
    return undefined;
  });
}

describe('Reglas', () => {
  it('muestra la matriz y la prioridad sin controles de edicion, con texto e icono', async () => {
    instalarApi(servidorReglas());
    await abrir('reglas', 'Reglas');
    const lista = await screen.findByRole('list', { name: 'Reglas por categoría' });
    // Ajustes Sprint 2: cada tarjeta tiene las mismas filas «Principal» y «También».
    const incendio = within(lista).getByText('Incendio').closest('li')!;
    expect(within(incendio).getByText('Principal').nextElementSibling).toHaveTextContent('Bomberos');
    expect(within(incendio).getByText('También').nextElementSibling).toHaveTextContent('Ninguna');
    const agresion = within(lista).getByText('Agresión').closest('li')!;
    expect(within(agresion).getByText('También').nextElementSibling).toHaveTextContent('SAMU si hay heridos');
    expect(within(lista).getByText('Urgente')).toBeInTheDocument();
    expect(within(lista).queryAllByRole('button')).toHaveLength(0);
    expect(screen.getByText(/matriz-09-v1/)).toBeInTheDocument();
  });

  it('parámetros en tarjetas: valores vigentes en la cabecera e historial como línea de tiempo con el vigente marcado', async () => {
    const conHistorial: ParametrosAlertas = {
      ...alertas,
      historial: [
        { ...alertas.vigente },
        { version: 'alertas-v0', radioM: 500, antiguedadH: 12, vigenteDesde: '2026-11-20T00:00:00.000Z', motivo: 'Prueba del piloto', actorNombre: 'Ana Torres' },
      ],
    };
    instalarApi(servidorReglas((l) => (l.ruta === `${ADM}/reglas/alertas` && l.metodo === 'GET' ? json(200, conHistorial) : undefined)));
    await abrir('reglas', 'Reglas');
    const vigentes = await screen.findByRole('list', { name: 'Valores vigentes de radio y antigüedad para alertar' });
    expect(within(vigentes).getAllByRole('listitem').map((li) => li.textContent)).toEqual(['Radio actual: 1 km', 'Antigüedad actual: 24 h']);
    const historial = screen.getByRole('list', { name: 'Historial de los parámetros de alertas' });
    const [actual, anterior] = within(historial).getAllByRole('listitem');
    expect(actual).toHaveTextContent('1 km · 24 h');
    expect(within(actual!).getByText('Vigente')).toHaveClass('estado-chip');
    expect(actual).toHaveTextContent('Valor inicial');
    expect(anterior).toHaveTextContent(/0[.,]5 km · 12 h/);
    expect(anterior).toHaveTextContent('Ana Torres');
    expect(within(anterior!).queryByText('Vigente')).not.toBeInTheDocument();
    expect(screen.getByText('Todavía no hay cambios registrados.')).toBeInTheDocument();
    const r = await axe.run(document.body, { rules: { 'color-contrast': { enabled: false }, region: { enabled: false } }, resultTypes: ['violations'] });
    expect(r.violations.map((v) => v.id)).toEqual([]);
  });

  it('los parámetros se eligen de una lista: horas de 1 a 24, distancia en km, y sin cambios no se envía', async () => {
    const { llamadas } = instalarApi(servidorReglas());
    await abrir('reglas', 'Reglas');
    const antiguedad = await screen.findByLabelText(/^Antigüedad máxima/);
    const horas = within(antiguedad).getAllByRole('option').map((o) => o.textContent);
    expect(horas).toHaveLength(24);
    expect(horas[0]).toBe('1 h');
    expect(horas[23]).toBe('24 h');
    expect(horas).not.toContain('48 h');
    expect(antiguedad).toHaveValue('24');
    const radio = screen.getByLabelText(/^Radio de cercanía/);
    const distancias = within(radio).getAllByRole('option').map((o) => o.textContent);
    expect(distancias[0]).toMatch(/^0[.,]1 km$/);
    expect(distancias).toContain('1 km');
    expect(distancias[distancias.length - 1]).toBe('10 km');
    expect(radio).toHaveValue('1000');
    const formulario = screen.getByRole('form', { name: 'Parámetros de alertas' });
    expect(within(formulario).getByText(/antigüedad máxima de 1 h a 24 h/)).toBeInTheDocument();
    await userEvent.click(within(formulario).getByRole('button', { name: 'Cambiar' }));
    expect(within(formulario).getByText('Los valores son iguales a los vigentes.')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(llamadas.some((l) => l.metodo === 'PUT')).toBe(false);
  });

  it('cambio valido con motivo: envia los valores y confirma', async () => {
    const { llamadas } = instalarApi(
      servidorReglas((l) =>
        l.metodo === 'PUT' && l.ruta === `${ADM}/reglas/alertas`
          ? json(200, { ...alertas, vigente: { ...alertas.vigente, radioM: 1500, antiguedadH: 12 } })
          : undefined,
      ),
    );
    await abrir('reglas', 'Reglas');
    const radio = await screen.findByLabelText(/^Radio de cercanía/);
    await userEvent.selectOptions(radio, '1.5 km');
    const antiguedad = screen.getByLabelText(/^Antigüedad máxima/);
    await userEvent.selectOptions(antiguedad, '12 h');
    await userEvent.click(within(screen.getByRole('form', { name: 'Parámetros de alertas' })).getByRole('button', { name: 'Cambiar' }));
    const dialogo = await escribirMotivo();
    await userEvent.click(within(dialogo).getByRole('button', { name: 'Guardar cambio' }));
    expect(await screen.findByText('Parámetros actualizados')).toBeInTheDocument();
    expect(llamadas.find((l) => l.metodo === 'PUT')?.cuerpo).toEqual({ radioM: 1500, antiguedadH: 12, motivo: MOTIVO });
  });

  it('422 de la API: el mensaje aparece junto al campo', async () => {
    instalarApi(
      servidorReglas((l) =>
        l.metodo === 'PUT' && l.ruta === `${ADM}/reglas/duplicados`
          ? json(422, { error: { code: 'VALIDATION_ERROR', fields: { distanciaM: 'Debe ser un entero de 100 a 1000.' } } })
          : undefined,
      ),
    );
    await abrir('reglas', 'Reglas');
    const distancia = await screen.findByLabelText(/^Distancia máxima/);
    await userEvent.selectOptions(distancia, '500');
    await userEvent.click(within(screen.getByRole('form', { name: 'Parámetros de duplicados' })).getByRole('button', { name: 'Cambiar' }));
    const dialogo = await escribirMotivo();
    await userEvent.click(within(dialogo).getByRole('button', { name: 'Guardar cambio' }));
    expect(await screen.findByText('Debe ser un entero de 100 a 1000.')).toBeInTheDocument();
  });
});

// --- Contactos -----------------------------------------------------------------------------

const DISTRITOS = [
  { id: 'DIS-01', nombre: 'Ayacucho', ubigeo: null },
  { id: 'DIS-03', nombre: 'Carmen Alto', ubigeo: null },
];
const central: ContactoAdministracion = {
  id: '55555555-5555-4555-8555-555555555555', institucion: 'pnp', nombre: 'Central PNP', numero: '105', distritoId: null, cobertura: 'Todo el piloto',
  fuente: 'Directorio oficial', verificadoEn: '2026-11-28', activo: true, actualizadoEn: '2026-11-29T15:00:00.000Z',
};
const serenazgo: ContactoAdministracion = {
  ...central, id: '66666666-6666-4666-8666-666666666666', institucion: 'serenazgo', nombre: 'Serenazgo de Carmen Alto', numero: '066312345',
  distritoId: 'DIS-03', cobertura: 'Carmen Alto', fuente: 'Municipalidad',
};

function servidorContactos(estado: { contactos: ContactoAdministracion[] }, sobre: (l: Llamada) => Falsa | undefined = () => undefined) {
  return servidor((l) => {
    const especial = sobre(l);
    if (especial) return especial;
    if (l.ruta === '/api/v1/publico/territorio/distritos') return json(200, { estado: 'pendiente', version: null, distritos: DISTRITOS });
    if (l.ruta === `${ADM}/contactos` && l.metodo === 'GET') return json(200, { contactos: estado.contactos, historial: [] });
    return undefined;
  });
}

describe('Contactos', () => {
  it('agruparPorCobertura conserva el orden de la API: todo el piloto primero y luego cada distrito', () => {
    expect(agruparPorCobertura([central, serenazgo]).map((g) => g.cobertura)).toEqual(['Todo el piloto', 'Carmen Alto']);
  });

  it('crear un contacto sin motivo: envia los datos y aparece en su grupo como activo', async () => {
    const estado = { contactos: [] as ContactoAdministracion[] };
    const { llamadas } = instalarApi(
      servidorContactos(estado, (l) => {
        if (l.ruta === `${ADM}/contactos` && l.metodo === 'POST') {
          estado.contactos.push(central);
          return json(201, { contacto: central });
        }
        return undefined;
      }),
    );
    await abrir('contactos', 'Contactos');
    expect(await screen.findByText(/Todavía no hay contactos/)).toBeInTheDocument();
    await userEvent.selectOptions(screen.getByLabelText(/^Institución/), 'pnp');
    await userEvent.type(screen.getByLabelText(/^Nombre visible/), 'Central PNP');
    await userEvent.type(screen.getByLabelText(/^Número/), '105');
    await userEvent.type(screen.getByLabelText(/^Fuente de verificación/), 'Directorio oficial');
    const fechaElegida = await elegirFecha();
    await userEvent.click(screen.getByRole('button', { name: 'Guardar contacto' }));
    expect(await screen.findByText('«Central PNP» agregado')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(llamadas.find((l) => l.metodo === 'POST')?.cuerpo).toEqual({
      institucion: 'pnp', nombre: 'Central PNP', numero: '105', distritoId: null, fuente: 'Directorio oficial', verificadoEn: fechaElegida,
    });
    const grupo = await screen.findByRole('list', { name: 'Contactos de Todo el piloto' });
    expect(grupo).toHaveTextContent('Central PNP');
    expect(grupo).toHaveTextContent('Activo');
  });

  it('422 de la API: el mensaje aparece junto al campo y se conserva lo escrito', async () => {
    instalarApi(
      servidorContactos({ contactos: [] }, (l) =>
        l.metodo === 'POST' ? json(422, { error: { code: 'VALIDATION_ERROR', fields: { numero: 'Escribe de 3 a 15 dígitos, con + inicial opcional.' } } }) : undefined,
      ),
    );
    await abrir('contactos', 'Contactos');
    await userEvent.selectOptions(await screen.findByLabelText(/^Institución/), 'pnp');
    await userEvent.type(screen.getByLabelText(/^Nombre visible/), 'Central PNP');
    await userEvent.type(screen.getByLabelText(/^Número/), '10a5');
    await userEvent.type(screen.getByLabelText(/^Fuente de verificación/), 'Directorio oficial');
    await elegirFecha();
    await userEvent.click(screen.getByRole('button', { name: 'Guardar contacto' }));
    expect(await screen.findByText('Escribe de 3 a 15 dígitos, con + inicial opcional.', { selector: 'span' })).toBeInTheDocument();
    expect(screen.getByLabelText(/^Nombre visible/)).toHaveValue('Central PNP');
  });

  it('tarjetas: cifras del catalogo e historial en tabla con la accion como chip', async () => {
    const inactivo: ContactoAdministracion = { ...serenazgo, activo: false, actualizadoEn: '2026-11-30T15:00:00.000Z' };
    const historial = [
      { contactoId: inactivo.id, contacto: inactivo.nombre, accion: 'desactivar', actorNombre: 'Ana Torres', creadoEn: '2026-11-30T15:00:00.000Z' },
      { contactoId: central.id, contacto: central.nombre, accion: 'crear', actorNombre: null, creadoEn: '2026-11-29T15:00:00.000Z' },
    ];
    instalarApi(
      servidorContactos({ contactos: [central, inactivo] }, (l) =>
        l.ruta === `${ADM}/contactos` && l.metodo === 'GET' ? json(200, { contactos: [central, inactivo], historial }) : undefined,
      ),
    );
    await abrir('contactos', 'Contactos');
    const resumen = await screen.findByRole('group', { name: 'Resumen de contactos' });
    expect(within(resumen).getByText('Contactos registrados').parentElement).toHaveTextContent('2');
    expect(within(resumen).getByText('Inactivos').parentElement).toHaveTextContent('1');
    const tarjeta = screen.getByRole('list', { name: 'Estado de Serenazgo de Carmen Alto' }).closest('li.contacto-tarjeta')!;
    expect(tarjeta).toHaveClass('contacto-tarjeta--inactivo');
    expect(within(tarjeta as HTMLElement).getByRole('button', { name: 'Reactivar Serenazgo de Carmen Alto' })).toBeInTheDocument();
    const tabla = within(screen.getByRole('region', { name: 'Historial de contactos' })).getByRole('table');
    expect(within(tabla).getAllByRole('columnheader').map((c) => c.textContent)).toEqual(['Fecha y hora', 'Acción', 'Contacto', 'Detalle', 'Usuario']);
    const [primera, segunda] = within(tabla).getAllByRole('row').slice(1);
    expect(within(primera!).getByText('Desactivación')).toHaveClass('estado-chip');
    expect(primera).toHaveTextContent('Dejó de mostrarse en la app.');
    expect(primera).toHaveTextContent('Ana Torres');
    expect(within(segunda!).getByText('Creación')).toBeInTheDocument();
    expect(segunda).toHaveTextContent('Administrador');
    const r = await axe.run(document.body, { rules: { 'color-contrast': { enabled: false }, region: { enabled: false } }, resultTypes: ['violations'] });
    expect(r.violations.map((v) => v.id)).toEqual([]);
  });

  it('agrupa por cobertura y desactiva sin pedir motivo', async () => {
    const estado = { contactos: [central, serenazgo] };
    const { llamadas } = instalarApi(
      servidorContactos(estado, (l) => {
        if (l.metodo === 'PATCH') {
          estado.contactos = [central, { ...serenazgo, activo: false }];
          return json(200, { contacto: { ...serenazgo, activo: false } });
        }
        return undefined;
      }),
    );
    await abrir('contactos', 'Contactos');
    expect(await screen.findByRole('list', { name: 'Contactos de Todo el piloto' })).toHaveTextContent('Central PNP');
    expect(screen.getByRole('list', { name: 'Contactos de Carmen Alto' })).toHaveTextContent('Serenazgo de Carmen Alto');
    await userEvent.click(screen.getByRole('button', { name: 'Desactivar Serenazgo de Carmen Alto' }));
    expect(await screen.findByText('«Serenazgo de Carmen Alto» desactivado')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(llamadas.find((l) => l.metodo === 'PATCH')?.cuerpo).toEqual({ activo: false });
    await waitFor(() => expect(screen.getByRole('list', { name: 'Estado de Serenazgo de Carmen Alto' })).toHaveTextContent('Inactivo'));
  });

  it('editar envia solo los campos cambiados y no hay edicion de textos publicos', async () => {
    const { llamadas } = instalarApi(
      servidorContactos({ contactos: [central] }, (l) => (l.metodo === 'PATCH' ? json(200, { contacto: { ...central, numero: '116' } }) : undefined)),
    );
    await abrir('contactos', 'Contactos');
    await userEvent.click(await screen.findByRole('button', { name: 'Editar Central PNP' }));
    const numero = screen.getByLabelText(/^Número/);
    await userEvent.clear(numero);
    await userEvent.type(numero, '116');
    await userEvent.click(screen.getByRole('button', { name: 'Guardar cambios' }));
    expect(await screen.findByText('«Central PNP» actualizado')).toBeInTheDocument();
    expect(llamadas.find((l) => l.metodo === 'PATCH')?.cuerpo).toEqual({ numero: '116' });
    expect(screen.queryByLabelText(/Funcionamiento|Privacidad|Finalidad/)).not.toBeInTheDocument();
  });
});

// --- Cuentas --------------------------------------------------------------------------------

const cuenta: CuentaCiudadana = { id: '44444444-4444-4444-8444-444444444444', nombre: 'Ana Ciudadana', correo: 'ana@correo.pe', estado: 'activo', creadaEn: '2026-11-20T10:00:00.000Z', historial: [] };

describe('Cuentas', () => {
  it('busca por correo exacto; 404 muestra el mensaje sin detalles y no hay listado', async () => {
    const { llamadas } = instalarApi(servidor((l) => (l.ruta.startsWith(`${ADM}/cuentas?`) ? json(404, { error: { code: 'NOT_FOUND' } }) : undefined)));
    await abrir('cuentas', 'Cuentas');
    expect(llamadas.some((l) => l.ruta.startsWith(`${ADM}/cuentas`))).toBe(false);
    await userEvent.type(screen.getByLabelText(/^Correo de la cuenta/), 'nadie@correo.pe');
    await userEvent.click(screen.getByRole('button', { name: 'Buscar' }));
    expect(await screen.findByText('No hay una cuenta ciudadana con ese correo')).toBeInTheDocument();
    expect(llamadas.find((l) => l.ruta.startsWith(`${ADM}/cuentas?`))?.ruta).toBe(`${ADM}/cuentas?correo=nadie%40correo.pe`);
  });

  it('correo incompleto: se indica junto al campo y no se consulta', async () => {
    const { llamadas } = instalarApi(servidor(() => undefined));
    await abrir('cuentas', 'Cuentas');
    await userEvent.type(screen.getByLabelText(/^Correo de la cuenta/), 'ana');
    await userEvent.click(screen.getByRole('button', { name: 'Buscar' }));
    expect(screen.getByText('Escribe el correo completo de la cuenta.', { selector: 'span' })).toBeInTheDocument();
    expect(llamadas.some((l) => l.ruta.startsWith(`${ADM}/cuentas`))).toBe(false);
  });

  it('suspender con motivo: muestra el estado nuevo y el historial, sin campos editables', async () => {
    instalarApi(
      servidor((l) => {
        if (l.ruta.startsWith(`${ADM}/cuentas?`)) return json(200, { cuenta });
        if (l.metodo === 'PATCH') {
          return json(200, {
            cuenta: { ...cuenta, estado: 'suspendido', historial: [{ estadoAnterior: 'activo', estadoNuevo: 'suspendido', motivo: MOTIVO, actorNombre: 'Ana Torres', creadoEn: '2026-11-29T15:00:00.000Z' }] },
          });
        }
        return undefined;
      }),
    );
    await abrir('cuentas', 'Cuentas');
    await userEvent.type(screen.getByLabelText(/^Correo de la cuenta/), 'ana@correo.pe');
    await userEvent.click(screen.getByRole('button', { name: 'Buscar' }));
    expect(await screen.findByText('Ana Ciudadana')).toBeInTheDocument();
    expect(screen.queryByLabelText(/^Nombre de la cuenta/)).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Suspender' }));
    const dialogo = await escribirMotivo();
    await userEvent.click(within(dialogo).getByRole('button', { name: 'Suspender' }));
    expect(await screen.findByText('Cuenta suspendida')).toBeInTheDocument();
    expect(screen.getByRole('list', { name: /Estado de la cuenta/ })).toHaveTextContent('Suspendida');
    const historial = within(screen.getByRole('region', { name: 'Historial de la cuenta' })).getByRole('table');
    expect(within(historial).getAllByRole('columnheader').map((c) => c.textContent)).toEqual(['Fecha y hora', 'Acción', 'Motivo', 'Realizado por']);
    expect(historial).toHaveTextContent(MOTIVO);
    expect(within(historial).getByText('Suspendida')).toHaveClass('estado-chip');
  });

  it('invitar administrador: confirma el envio; un correo ya registrado muestra el mensaje generico', async () => {
    instalarApi(
      servidor((l) => {
        if (l.ruta !== `${ADM}/administradores`) return undefined;
        const c = l.cuerpo as { correo: string };
        return c.correo === 'ana@correo.pe' ? json(409, { error: { code: 'CORREO_NO_DISPONIBLE' } }) : json(202, { estado: 'invitacion_encolada' });
      }),
    );
    await abrir('cuentas', 'Cuentas');
    const formulario = screen.getByRole('form', { name: 'Invitar administrador' });
    await userEvent.type(within(formulario).getByLabelText(/^Nombre/), 'Nueva Administradora');
    await userEvent.type(within(formulario).getByLabelText(/^Correo/), 'nueva@muni.gob.pe');
    await userEvent.click(within(formulario).getByRole('button', { name: 'Invitar' }));
    expect(await screen.findByText('Invitación enviada')).toBeInTheDocument();
    await userEvent.type(within(formulario).getByLabelText(/^Nombre/), 'Otra');
    await userEvent.type(within(formulario).getByLabelText(/^Correo/), 'ana@correo.pe');
    await userEvent.click(within(formulario).getByRole('button', { name: 'Invitar' }));
    expect(await within(formulario).findByText('Este correo no está disponible para una invitación.')).toBeInTheDocument();
  });
});
