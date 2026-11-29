import { describe, expect, it } from '@jest/globals';
import { LecturaContacto } from '../../src/modules/reportes/aplicacion/lectura-contacto';
import type { ContactoRepositorio, DatosContactoEnvio, ModalidadContacto } from '../../src/modules/reportes/aplicacion/puertos/contacto.port';

/** consolidacion-telefono-contacto, tarea 1.3: entrega segun la modalidad y auditoria previa. */
const AHORA = new Date('2026-11-29T15:00:00.000Z');
const INCIDENTE = '11111111-1111-4111-8111-111111111111';
const OPERADOR = '22222222-2222-4222-8222-222222222222';
const AUTOR = '33333333-3333-4333-8333-333333333333';

function repositorio(datos: DatosContactoEnvio | null, falla = false) {
  const accesos: { incidenteId: string; usuarioId: string; modalidad: ModalidadContacto; ahora: Date }[] = [];
  const repo: ContactoRepositorio = {
    datosContacto: async () => datos,
    registrarAcceso: async (incidenteId, usuarioId, modalidad, ahora) => {
      if (falla) throw new Error('fallo de almacenamiento');
      accesos.push({ incidenteId, usuarioId, modalidad, ahora });
    },
  };
  return { repo, accesos };
}

describe('LecturaContacto', () => {
  it('invitado: devuelve su telefono y registra la entrega sin el numero', async () => {
    const { repo, accesos } = repositorio({ modalidad: 'invitado', telefonoContacto: '987654321', autorUsuarioId: null });
    const pedidos: string[] = [];
    const lectura = new LecturaContacto(repo, async (id) => (pedidos.push(id), null), () => AHORA);
    expect(await lectura.contacto(INCIDENTE, OPERADOR)).toEqual({ modalidad: 'invitado', telefono: '987654321', motivo: null });
    expect(accesos).toEqual([{ incidenteId: INCIDENTE, usuarioId: OPERADOR, modalidad: 'invitado', ahora: AHORA }]);
    expect(JSON.stringify(accesos)).not.toContain('987654321');
    expect(pedidos).toEqual([]);
  });

  it('cuenta con autorizacion: pide el telefono a Identidad por el autor y registra la entrega', async () => {
    const { repo, accesos } = repositorio({ modalidad: 'cuenta', telefonoContacto: null, autorUsuarioId: AUTOR });
    const pedidos: string[] = [];
    const lectura = new LecturaContacto(repo, async (id) => (pedidos.push(id), '912345678'), () => AHORA);
    expect(await lectura.contacto(INCIDENTE, OPERADOR)).toEqual({ modalidad: 'cuenta', telefono: '912345678', motivo: null });
    expect(pedidos).toEqual([AUTOR]);
    expect(accesos.map((a) => a.modalidad)).toEqual(['cuenta']);
  });

  it('cuenta sin autorizacion: no_compartido, sin numero y sin registro de entrega', async () => {
    const { repo, accesos } = repositorio({ modalidad: 'cuenta', telefonoContacto: null, autorUsuarioId: AUTOR });
    const lectura = new LecturaContacto(repo, async () => null, () => AHORA);
    expect(await lectura.contacto(INCIDENTE, OPERADOR)).toEqual({ modalidad: 'cuenta', telefono: null, motivo: 'no_compartido' });
    expect(accesos).toEqual([]);
  });

  it('si falla la auditoria, propaga el error y no devuelve el numero', async () => {
    const { repo } = repositorio({ modalidad: 'invitado', telefonoContacto: '987654321', autorUsuarioId: null }, true);
    const lectura = new LecturaContacto(repo, async () => null, () => AHORA);
    await expect(lectura.contacto(INCIDENTE, OPERADOR)).rejects.toThrow('fallo de almacenamiento');
  });

  it('envio inexistente: null', async () => {
    const { repo, accesos } = repositorio(null);
    expect(await new LecturaContacto(repo, async () => '900000000', () => AHORA).contacto(INCIDENTE, OPERADOR)).toBeNull();
    expect(accesos).toEqual([]);
  });
});
