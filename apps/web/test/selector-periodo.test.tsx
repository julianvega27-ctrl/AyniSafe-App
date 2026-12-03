import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import axe from 'axe-core';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { SelectorFecha, SelectorPeriodo } from '../src/componentes/SelectorPeriodo';

function Arnes({ inicial = ['', ''], alCambiar }: { inicial?: [string, string]; alCambiar?: (d: string, h: string) => void }) {
  const [[desde, hasta], setPeriodo] = useState<[string, string]>(inicial);
  return (
    <SelectorPeriodo
      etiqueta="Periodo"
      desde={desde}
      hasta={hasta}
      maxDias={31}
      onChange={(d, h) => {
        setPeriodo([d, h]);
        alCambiar?.(d, h);
      }}
    />
  );
}

const dia = (dialogo: HTMLElement, iso: string) => dialogo.querySelector<HTMLButtonElement>(`[data-dia="${iso}"]`)!;
const abrir = async (usuario: ReturnType<typeof userEvent.setup>) => {
  await usuario.click(screen.getByRole('button', { name: /^Periodo/ }));
  return screen.findByRole('dialog', { name: 'Elegir periodo' });
};

describe('SelectorPeriodo (calendario de inicio y final)', () => {
  it('sin periodo muestra el valor predeterminado y abre el calendario con el mes de hoy', async () => {
    const usuario = userEvent.setup();
    render(<Arnes />);
    const boton = screen.getByRole('button', { name: /^Periodo/ });
    expect(boton).toHaveTextContent('Últimos 7 días');
    expect(boton).toHaveAttribute('aria-expanded', 'false');
    const dialogo = await abrir(usuario);
    expect(boton).toHaveAttribute('aria-expanded', 'true');
    expect(within(dialogo).getByText('Elige la fecha de inicio y luego la final.')).toBeInTheDocument();
    expect(within(dialogo).getByRole('grid')).toBeInTheDocument();
  });

  it('elegir inicio y final aplica el filtro, cierra el calendario y devuelve el foco al control', async () => {
    const usuario = userEvent.setup();
    const alCambiar = vi.fn();
    render(<Arnes inicial={['2026-11-01', '2026-11-02']} alCambiar={alCambiar} />);
    const dialogo = await abrir(usuario);
    await usuario.click(dia(dialogo, '2026-11-10'));
    expect(alCambiar).not.toHaveBeenCalled();
    expect(within(dialogo).getByText(/Inicio: 10 nov\.? 2026\. Elige la fecha final \(máximo 31 días\)\./)).toBeInTheDocument();
    await usuario.click(dia(dialogo, '2026-11-14'));
    expect(alCambiar).toHaveBeenCalledWith('2026-11-10', '2026-11-14');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    const boton = screen.getByRole('button', { name: /^Periodo/ });
    expect(boton).toHaveTextContent(/10 nov\.? 2026 – 14 nov\.? 2026/);
    expect(boton).toHaveFocus();
  });

  it('si el segundo día es anterior, los extremos se ordenan', async () => {
    const usuario = userEvent.setup();
    const alCambiar = vi.fn();
    render(<Arnes inicial={['2026-11-20', '2026-11-21']} alCambiar={alCambiar} />);
    const dialogo = await abrir(usuario);
    await usuario.click(dia(dialogo, '2026-11-20'));
    await usuario.click(dia(dialogo, '2026-11-05'));
    expect(alCambiar).toHaveBeenCalledWith('2026-11-05', '2026-11-20');
  });

  it('un mismo día como inicio y final es un periodo de un día', async () => {
    const usuario = userEvent.setup();
    const alCambiar = vi.fn();
    render(<Arnes inicial={['2026-11-20', '2026-11-21']} alCambiar={alCambiar} />);
    const dialogo = await abrir(usuario);
    await usuario.click(dia(dialogo, '2026-11-08'));
    await usuario.click(dia(dialogo, '2026-11-08'));
    expect(alCambiar).toHaveBeenCalledWith('2026-11-08', '2026-11-08');
  });

  it('no deja pasar de 31 días: los días fuera del límite quedan deshabilitados y no se eligen', async () => {
    const usuario = userEvent.setup();
    const alCambiar = vi.fn();
    render(<Arnes inicial={['2026-11-20', '2026-11-21']} alCambiar={alCambiar} />);
    const dialogo = await abrir(usuario);
    await usuario.click(dia(dialogo, '2026-11-01'));
    await usuario.click(within(dialogo).getByRole('button', { name: 'Mes siguiente' }));
    // 1 de noviembre + 30 días = 1 de diciembre (31 días contando ambos extremos); el 2 ya no.
    expect(dia(dialogo, '2026-12-02')).toHaveAttribute('aria-disabled', 'true');
    expect(dia(dialogo, '2026-12-02')).not.toHaveAttribute('disabled');
    expect(dia(dialogo, '2026-12-01')).not.toHaveAttribute('aria-disabled');
    await usuario.click(dia(dialogo, '2026-12-02'));
    expect(alCambiar).not.toHaveBeenCalled();
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    await usuario.click(dia(dialogo, '2026-12-01'));
    expect(alCambiar).toHaveBeenCalledWith('2026-11-01', '2026-12-01');
  });

  it('teclado: flechas mueven el día activo, AvPág cambia de mes, Enter elige y Escape cierra devolviendo el foco', async () => {
    const usuario = userEvent.setup();
    const alCambiar = vi.fn();
    render(<Arnes inicial={['2026-11-10', '2026-11-12']} alCambiar={alCambiar} />);
    const dialogo = await abrir(usuario);
    expect(dia(dialogo, '2026-11-10')).toHaveFocus();
    await usuario.keyboard('{ArrowRight}{ArrowDown}');
    expect(dia(dialogo, '2026-11-18')).toHaveFocus();
    await usuario.keyboard('{Enter}');
    await usuario.keyboard('{PageDown}');
    expect(within(dialogo).getByText('diciembre de 2026')).toBeInTheDocument();
    expect(dia(dialogo, '2026-12-18')).toHaveFocus();
    await usuario.keyboard('{Enter}');
    expect(alCambiar).toHaveBeenCalledWith('2026-11-18', '2026-12-18');
    // Escape sin elegir el final cierra y devuelve el foco al control.
    const dialogo2 = await abrir(usuario);
    await usuario.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Periodo/ })).toHaveFocus();
    expect(dialogo2).not.toBeInTheDocument();
  });

  it('«Quitar periodo» limpia el filtro', async () => {
    const usuario = userEvent.setup();
    const alCambiar = vi.fn();
    render(<Arnes inicial={['2026-11-10', '2026-11-12']} alCambiar={alCambiar} />);
    const dialogo = await abrir(usuario);
    await usuario.click(within(dialogo).getByRole('button', { name: 'Quitar periodo' }));
    expect(alCambiar).toHaveBeenCalledWith('', '');
    expect(screen.getByRole('button', { name: /^Periodo/ })).toHaveTextContent('Últimos 7 días');
  });

  it('accesibilidad: sin violaciones de axe con el calendario abierto', async () => {
    const usuario = userEvent.setup();
    render(<Arnes inicial={['2026-11-10', '2026-11-12']} />);
    await abrir(usuario);
    const r = await axe.run(document.body, { rules: { 'color-contrast': { enabled: false }, region: { enabled: false } }, resultTypes: ['violations'] });
    expect(r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.html).join(' | ')}`)).toEqual([]);
  });

  it('Escape con el calendario abierto no llega al diálogo que lo contiene', async () => {
    const usuario = userEvent.setup();
    const fuera = vi.fn();
    render(
      <div onKeyDown={fuera}>
        <Arnes inicial={['2026-11-10', '2026-11-12']} />
      </div>,
    );
    await abrir(usuario);
    await usuario.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(fuera).not.toHaveBeenCalled();
    // Con el calendario cerrado, Escape sigue su camino.
    await usuario.keyboard('{Escape}');
    expect(fuera).toHaveBeenCalled();
  });
});

function ArnesFecha({ alCambiar }: { alCambiar: (v: string) => void }) {
  const [valor, setValor] = useState('2026-11-28');
  return (
    <SelectorFecha
      etiqueta="Fecha de verificación"
      valor={valor}
      error="Indica la fecha de verificación."
      onChange={(v) => {
        setValor(v);
        alCambiar(v);
      }}
    />
  );
}

describe('SelectorFecha (una sola fecha, mismo calendario)', () => {
  it('un clic elige la fecha, cierra el calendario, devuelve el foco y se muestra el error junto al control', async () => {
    const usuario = userEvent.setup();
    const alCambiar = vi.fn();
    render(<ArnesFecha alCambiar={alCambiar} />);
    const boton = screen.getByRole('button', { name: /^Fecha de verificación/ });
    expect(boton).toHaveTextContent(/28 nov\.? 2026/);
    expect(boton).toHaveAccessibleDescription('Indica la fecha de verificación.');
    await usuario.click(boton);
    const dialogo = await screen.findByRole('dialog', { name: 'Elegir fecha de verificación' });
    expect(within(dialogo).getByText('Elige la fecha.')).toBeInTheDocument();
    expect(within(dialogo).queryByRole('button', { name: 'Quitar periodo' })).not.toBeInTheDocument();
    expect(dia(dialogo, '2026-11-28')).toHaveAttribute('aria-pressed', 'true');
    await usuario.click(dia(dialogo, '2026-11-05'));
    expect(alCambiar).toHaveBeenCalledWith('2026-11-05');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(boton).toHaveFocus();
    expect(boton).toHaveTextContent(/5 nov\.? 2026/);
  });

  it('sin fecha muestra «Elegir fecha»', () => {
    render(<SelectorFecha etiqueta="Fecha del contraste" valor="" onChange={() => undefined} />);
    expect(screen.getByRole('button', { name: /^Fecha del contraste/ })).toHaveTextContent('Elegir fecha');
  });
});
