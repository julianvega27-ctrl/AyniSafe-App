import { useEffect, useId, useState, type FormEvent } from 'react';
import { api, type ParametrosAlertas, type ParametrosDuplicados, type Rango, type ReglasEnrutamiento, type Resultado } from '../../api/cliente';
import { Boton } from '../../componentes/Boton';
import { Campo } from '../../componentes/Campo';
import { Icono } from '../../componentes/iconos';
import { Mensaje } from '../../componentes/Mensaje';
import { useSesion } from '../../sesion/SesionContexto';
import { PRIORIDAD } from '../incidentes/etiquetas';
import { avisoDeError, AvisoAdminMensaje, DialogoMotivo, EstadoCarga, fechaHora, textoFallo, useCargaAdmin, type AvisoAdmin } from './comun';

/**
 * Reglas (consolidacion 11, RF24): la matriz de enrutamiento y la tabla de prioridad se consultan sin
 * editarse; el radio de cercania, la antiguedad para alertar y los parametros de duplicados se cambian con
 * motivo, dentro de los limites y con historial.
 */
export function ReglasPanel() {
  return (
    <div className="page-stack">
      <ParametrosAlertasBloque />
      <ParametrosDuplicadosBloque />
      <MatrizBloque />
    </div>
  );
}

const fueraDeRango = (valor: string, r: Rango, unidad: string): string | null => {
  const n = Number(valor);
  return valor.trim() === '' || !Number.isInteger(n) || n < r.min || n > r.max
    ? `Debe ser un número entero de ${r.min.toLocaleString('es-PE')} a ${r.max.toLocaleString('es-PE')} ${unidad}.`
    : null;
};

interface CampoNumerico {
  readonly clave: string;
  readonly etiqueta: string;
  readonly unidad: string;
  readonly rango: Rango;
  readonly vigente: number;
}

/** Formulario de dos parametros con limites; abre el dialogo de motivo solo si los valores son validos y cambian. */
function FormularioParametros({
  titulo,
  campos,
  onGuardar,
}: {
  titulo: string;
  campos: readonly CampoNumerico[];
  onGuardar: (valores: Record<string, number>, motivo: string) => Promise<Resultado<unknown>>;
}) {
  const { expirar } = useSesion();
  const [valores, setValores] = useState<Record<string, string>>(() => Object.fromEntries(campos.map((c) => [c.clave, String(c.vigente)])));
  const [errores, setErrores] = useState<Record<string, string>>({});
  const [confirmar, setConfirmar] = useState(false);
  const [aviso, setAviso] = useState<AvisoAdmin | null>(null);
  const firma = campos.map((c) => `${c.clave}:${c.vigente}`).join(',');
  // Tras guardar se recargan los vigentes: el formulario se sincroniza con lo confirmado por la API.
  useEffect(
    () => setValores(Object.fromEntries(campos.map((c) => [c.clave, String(c.vigente)]))),
    // `firma` resume los valores vigentes de `campos`, que es un arreglo nuevo en cada render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [firma],
  );

  function revisar(e: FormEvent) {
    e.preventDefault();
    const locales: Record<string, string> = {};
    for (const c of campos) {
      const error = fueraDeRango(valores[c.clave] ?? '', c.rango, c.unidad);
      if (error) locales[c.clave] = error;
    }
    if (!Object.keys(locales).length && campos.every((c) => Number(valores[c.clave]) === c.vigente)) {
      locales[campos[0]!.clave] = 'Los valores son iguales a los vigentes.';
    }
    setErrores(locales);
    setAviso(null);
    if (!Object.keys(locales).length) setConfirmar(true);
  }

  async function guardar(motivo: string): Promise<string | null> {
    const numeros = Object.fromEntries(campos.map((c) => [c.clave, Number(valores[c.clave])]));
    const r = await onGuardar(numeros, motivo);
    if (r.tipo === 'ok') {
      setConfirmar(false);
      setAviso({
        tipo: 'exito',
        titulo: 'Parámetros actualizados',
        texto: 'Se aplican desde la próxima evaluación.',
      });
      return null;
    }
    if (r.tipo === 'error' && r.estado === 422 && r.campos && campos.some((c) => r.campos![c.clave])) {
      setConfirmar(false);
      setErrores({ ...r.campos });
      return null;
    }
    const a = avisoDeError(r, expirar);
    if (!a) setConfirmar(false);
    return textoFallo(a);
  }

  return (
    <>
      <AvisoAdminMensaje aviso={aviso} onCerrar={() => setAviso(null)} />
      <form className="form-grid compact" onSubmit={revisar} aria-label={titulo} noValidate>
        {campos.map((c) => (
          <Campo
            key={c.clave}
            etiqueta={`${c.etiqueta} (${c.unidad})`}
            ayuda={`De ${c.rango.min.toLocaleString('es-PE')} a ${c.rango.max.toLocaleString('es-PE')} ${c.unidad}.`}
            type="number"
            inputMode="numeric"
            min={c.rango.min}
            max={c.rango.max}
            step={1}
            value={valores[c.clave] ?? ''}
            onChange={(e) => setValores((v) => ({ ...v, [c.clave]: e.target.value }))}
            error={errores[c.clave]}
          />
        ))}
        <div className="form-grid__acciones">
          <Boton type="submit">
            Cambiar
          </Boton>
        </div>
      </form>
      {confirmar ? (
        <DialogoMotivo
          titulo={`Cambiar ${titulo.toLowerCase()}`}
          descripcion={campos.map((c) => `${c.etiqueta}: ${Number(valores[c.clave]).toLocaleString('es-PE')} ${c.unidad}`).join(' · ')}
          accion="Guardar cambio"
          onConfirmar={guardar}
          onCancelar={() => setConfirmar(false)}
        />
      ) : null}
    </>
  );
}

function Historial({
  etiqueta,
  filas,
}: {
  etiqueta: string;
  filas: readonly {
    clave: string;
    texto: string;
    motivo: string;
    fecha: string;
    actor: string | null;
  }[];
}) {
  const id = useId();
  return (
    <div className="form-grid compact">
      <h3 id={id} className="form-grid__completo">
        {etiqueta}
      </h3>
      <ul className="cards form-grid__completo" aria-labelledby={id}>
        {filas.map((f) => (
          <li key={f.clave} className="mini-card">
            <strong>{f.texto}</strong>
            <span>{f.motivo}</span>
            <small>
              {fechaHora(f.fecha)} · {f.actor ?? 'Valor inicial'}
            </small>
          </li>
        ))}
      </ul>
    </div>
  );
}

function ParametrosAlertasBloque() {
  const id = useId();
  const [carga, recargar] = useCargaAdmin((senal) => api.parametrosAlertas(senal));
  return (
    <section className="panel" aria-labelledby={id}>
      <div className="panel-heading">
        <div>
          <span className="eyebrow">Alertas preventivas</span>
          <h2 id={id}>Radio y antigüedad para alertar</h2>
        </div>
      </div>
      <EstadoCarga carga={carga} recargar={recargar} texto="Cargando los parámetros de alertas…">
        {(d: ParametrosAlertas) => (
          <>
            <p className="campo__ayuda">
              Vigente: radio de {d.vigente.radioM.toLocaleString('es-PE')} m y avisos de incidentes ocurridos hace menos de {d.vigente.antiguedadH} h.
            </p>
            <FormularioParametros
              titulo="Parámetros de alertas"
              campos={[
                {
                  clave: 'radioM',
                  etiqueta: 'Radio de cercanía',
                  unidad: 'm',
                  rango: d.limites.radioM,
                  vigente: d.vigente.radioM,
                },
                {
                  clave: 'antiguedadH',
                  etiqueta: 'Antigüedad máxima',
                  unidad: 'h',
                  rango: d.limites.antiguedadH,
                  vigente: d.vigente.antiguedadH,
                },
              ]}
              onGuardar={async (v, motivo) => {
                const r = await api.cambiarParametrosAlertas(v.radioM!, v.antiguedadH!, motivo);
                if (r.tipo === 'ok') recargar();
                return r;
              }}
            />
            <Historial
              etiqueta="Historial de los parámetros de alertas"
              filas={d.historial.map((h) => ({
                clave: h.version,
                texto: `${h.radioM.toLocaleString('es-PE')} m · ${h.antiguedadH} h`,
                motivo: h.motivo,
                fecha: h.vigenteDesde,
                actor: h.actorNombre,
              }))}
            />
          </>
        )}
      </EstadoCarga>
    </section>
  );
}

function ParametrosDuplicadosBloque() {
  const id = useId();
  const [carga, recargar] = useCargaAdmin((senal) => api.parametrosDuplicados(senal));
  return (
    <section className="panel" aria-labelledby={id}>
      <div className="panel-heading">
        <div>
          <span className="eyebrow">Análisis</span>
          <h2 id={id}>Posibles duplicados</h2>
        </div>
      </div>
      <EstadoCarga carga={carga} recargar={recargar} texto="Cargando los parámetros de duplicados…">
        {(d: ParametrosDuplicados) => (
          <>
            <p className="campo__ayuda">
              Se sugieren incidentes de la misma categoría a {d.vigente.distanciaM.toLocaleString('es-PE')} m o menos y con {d.vigente.ventanaMin} min o menos
              de diferencia. «Misma categoría» no se cambia. La sugerencia solo propone: el operador confirma la vinculación.
            </p>
            <FormularioParametros
              titulo="Parámetros de duplicados"
              campos={[
                {
                  clave: 'distanciaM',
                  etiqueta: 'Distancia máxima',
                  unidad: 'm',
                  rango: d.limites.distanciaM,
                  vigente: d.vigente.distanciaM,
                },
                {
                  clave: 'ventanaMin',
                  etiqueta: 'Ventana máxima',
                  unidad: 'min',
                  rango: d.limites.ventanaMin,
                  vigente: d.vigente.ventanaMin,
                },
              ]}
              onGuardar={async (v, motivo) => {
                const r = await api.cambiarParametrosDuplicados(v.distanciaM!, v.ventanaMin!, motivo);
                if (r.tipo === 'ok') recargar();
                return r;
              }}
            />
            <Historial
              etiqueta="Historial de los parámetros de duplicados"
              filas={d.historial.map((h) => ({
                clave: h.version,
                texto: `${h.distanciaM.toLocaleString('es-PE')} m · ${h.ventanaMin} min`,
                motivo: h.motivo,
                fecha: h.vigenteDesde,
                actor: h.actorNombre,
              }))}
            />
          </>
        )}
      </EstadoCarga>
    </section>
  );
}

function MatrizBloque() {
  const id = useId();
  const [carga, recargar] = useCargaAdmin((senal) => api.reglasEnrutamiento(senal));
  return (
    <section className="panel" aria-labelledby={id}>
      <div className="panel-heading">
        <div>
          <span className="eyebrow">Solo consulta</span>
          <h2 id={id}>Destinatarios y prioridad por categoría</h2>
        </div>
      </div>
      <EstadoCarga carga={carga} recargar={recargar} texto="Cargando la matriz de enrutamiento…">
        {(d: ReglasEnrutamiento) => {
          const prioridad = new Map(d.prioridad.tabla.map((p) => [p.categoriaId, p.prioridad]));
          return (
            <>
              <Mensaje tipo="info">
                Matriz {d.matriz.version} y tabla {d.prioridad.version}. No se editan desde el panel. La prioridad es una propuesta inicial que el operador
                confirma o corrige; no es triaje clínico.
              </Mensaje>
              {/* Ajustes Sprint 2: rejilla de columnas iguales; nombre y prioridad en la cabecera de cada tarjeta. */}
              <ul className="cards cards--rejilla" aria-label="Reglas por categoría">
                {d.matriz.reglas.map((r) => {
                  const p = prioridad.get(r.categoriaId);
                  // Ajustes Sprint 2: todas las tarjetas con las mismas filas; la regla del accidente va en «También».
                  const adicionales = [
                    ...r.simultaneas.map((s) => s.nombre),
                    ...(r.accidente
                      ? ['SAMU como principal si hay heridos o atención médica (PNP pasa a simultánea)']
                      : r.samuSiHeridos
                        ? ['SAMU si hay heridos']
                        : []),
                  ];
                  return (
                    <li key={r.categoriaId} className="mini-card">
                      {/* La insignia va primero: misma posicion en todas las tarjetas, sin depender del largo del nombre. */}
                      <div className="mini-card__cabecera">
                        {p ? (
                          <ul className="estados" aria-label={`Prioridad propuesta para ${r.categoria}`}>
                            <li className={`priority-badge ${PRIORIDAD[p].clase}`}>
                              <Icono nombre={PRIORIDAD[p].icono} />
                              {PRIORIDAD[p].texto}
                            </li>
                          </ul>
                        ) : null}
                        <strong>{r.categoria}</strong>
                      </div>
                      <dl className="kv kv--tarjeta">
                        <dt>Principal</dt>
                        <dd>{r.principal.nombre}</dd>
                        <dt>También</dt>
                        <dd className={adicionales.length ? undefined : 'kv__vacio'}>{adicionales.length ? adicionales.join(', ') : 'Ninguna'}</dd>
                      </dl>
                    </li>
                  );
                })}
              </ul>
            </>
          );
        }}
      </EstadoCarga>
    </section>
  );
}
