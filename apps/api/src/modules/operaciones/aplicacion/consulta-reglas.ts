import { reglasMatriz, VERSION_MATRIZ } from '../dominio/matriz';
import { CONFIGURACION_PRIORIDAD } from '../dominio/prioridad';

export interface NombresReglas {
  readonly categorias: () => Promise<ReadonlyMap<string, string>>;
  readonly instituciones: () => Promise<ReadonlyMap<string, string>>;
}

/**
 * Consolidacion 11 (RF24, documento 11 §4): la matriz de enrutamiento y la tabla de prioridad vigentes,
 * de solo lectura. Son las mismas constantes que aplica el enrutamiento; el panel no las edita.
 */
export class ConsultarReglas {
  constructor(private readonly nombres: NombresReglas) {}

  async ejecutar() {
    const [categorias, instituciones] = await Promise.all([this.nombres.categorias(), this.nombres.instituciones()]);
    const institucion = (id: string) => ({ id, nombre: instituciones.get(id) ?? id });
    return {
      matriz: {
        version: VERSION_MATRIZ,
        reglas: reglasMatriz().map((r) => ({
          categoriaId: r.categoriaId,
          categoria: categorias.get(r.categoriaId) ?? r.categoriaId,
          principal: institucion(r.principal),
          simultaneas: r.simultaneas.map(institucion),
          samuSiHeridos: r.samuSiHeridos,
          accidente: r.accidente,
        })),
      },
      prioridad: {
        version: CONFIGURACION_PRIORIDAD.version,
        tabla: Object.entries(CONFIGURACION_PRIORIDAD.tabla).map(([categoriaId, prioridad]) => ({
          categoriaId,
          categoria: categorias.get(categoriaId) ?? categoriaId,
          prioridad,
        })),
      },
    };
  }
}
