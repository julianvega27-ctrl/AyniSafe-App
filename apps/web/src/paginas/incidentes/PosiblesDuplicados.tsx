import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import { api, type ResumenIncidente, type SugerenciaDuplicado } from '../../api/cliente';
import { Boton } from '../../componentes/Boton';
import { Campo } from '../../componentes/Campo';
import { Dialogo } from '../../componentes/Dialogo';
import { FalloDeConexion } from '../../componentes/FalloDeConexion';
import { Icono } from '../../componentes/iconos';
import { Mensaje } from '../../componentes/Mensaje';
import { useSesion } from '../../sesion/SesionContexto';
import { DialogoVinculo } from './Atencion';
import { ESTADO, fecha } from './etiquetas';

/**
 * Posibles duplicados en el resumen (consolidacion 5, RF13, spec `web/bandeja-incidentes`). La API
 * los sugiere en segundo plano; el operador los revisa. Las acciones solo aparecen si la API permite
 * «vincular» y la confirmacion usa la vinculacion existente. Un fallo aqui no bloquea el resumen.
 */

type Carga =
  | { readonly estado: 'cargando' }
  | { readonly estado: 'listo'; readonly sugerencias: readonly SugerenciaDuplicado[] }
  | { readonly estado: 'fallo'; readonly causa: 'red' | 'servicio' };

const largo = (t: string) => [...t.trim()].length;

/** «a 120 m · 40 min de diferencia» (1 h 5 min a partir de una hora). */
export function textoCercania(s: Pick<SugerenciaDuplicado, 'distanciaM' | 'diferenciaMin'>): string {
  const h = Math.floor(s.diferenciaMin / 60);
  const m = s.diferenciaMin % 60;
  const tiempo = h ? `${h} h${m ? ` ${m} min` : ''}` : `${m} min`;
  return `a ${s.distanciaM} m · ${tiempo} de diferencia`;
}

export function BloquePosiblesDuplicados({
  resumen,
  version,
  onActualizado,
}: {
  resumen: ResumenIncidente;
  /** Cambia cuando el resumen se recarga: vuelve a pedir las sugerencias. */
  version: number;
  onActualizado: (aviso: string) => void;
}) {
  const { expirar } = useSesion();
  const [carga, setCarga] = useState<Carga>({ estado: 'cargando' });
  const [intento, setIntento] = useState(0);
  const [aviso, setAviso] = useState<string | null>(null);
  const [vincular, setVincular] = useState<SugerenciaDuplicado | null>(null);
  const [descartar, setDescartar] = useState<SugerenciaDuplicado | null>(null);
  const seccion = useRef<HTMLElement>(null);
  const puedeVincular = resumen.atencion?.accionesPermitidas.includes('vincular') ?? false;

  useEffect(() => {
    const control = new AbortController();
    setCarga({ estado: 'cargando' });
    api
      .posiblesDuplicados(resumen.id, control.signal)
      .then((r) => {
        // Una respuesta sin lista se trata como fallo del servicio: nunca rompe el resumen.
        if (r.tipo === 'ok' && Array.isArray(r.datos.sugerencias)) setCarga({ estado: 'listo', sugerencias: r.datos.sugerencias });
        else if (r.tipo === 'error' && r.estado === 401) expirar();
        else setCarga({ estado: 'fallo', causa: r.tipo === 'red' ? 'red' : 'servicio' });
      })
      .catch(() => {
        /* cancelada al salir */
      });
    return () => control.abort();
  }, [resumen.id, version, intento, expirar]);

  function descartada(s: SugerenciaDuplicado) {
    setDescartar(null);
    setCarga((c) => (c.estado === 'listo' ? { estado: 'listo', sugerencias: c.sugerencias.filter((x) => x.id !== s.id) } : c));
    setAviso(`Sugerencia descartada: ${s.incidente.referencia} no es el mismo hecho.`);
    // La sugerencia ya no existe: el foco queda en el bloque.
    queueMicrotask(() => seccion.current?.focus());
  }

  return (
    <section className="panel" aria-labelledby="titulo-duplicados" ref={seccion} tabIndex={-1}>
      <div className="panel-heading">
        <div>
          <span className="eyebrow">Análisis</span>
          <h2 id="titulo-duplicados">Posibles duplicados</h2>
        </div>
      </div>
      <p className="nota-panel">
        Reportes de la misma categoría, cercanos en lugar y hora, que también ve tu sede. Revisa si describen el mismo hecho: la sugerencia no vincula
        por sí sola.
      </p>
      {aviso ? (
        <div role="status">
          <Mensaje tipo="exito" titulo={aviso}>
            Puedes volver a revisarlo desde el otro caso si cambia la información.
          </Mensaje>
        </div>
      ) : null}
      {carga.estado === 'cargando' ? (
        <p role="status" className="pendiente">
          <Icono nombre="reloj" />
          <span>Buscando posibles duplicados…</span>
        </p>
      ) : carga.estado === 'fallo' ? (
        <FalloDeConexion tipo={carga.causa} onReintentar={() => setIntento((n) => n + 1)} />
      ) : carga.sugerencias.length === 0 ? (
        <p className="metadatos">Sin posibles duplicados.</p>
      ) : (
        <ul className="cards cards--respuestas" aria-label="Posibles duplicados">
          {carga.sugerencias.map((s) => (
            <li key={s.id} className="mini-card">
              <span>
                <Link to={`/panel/operador/incidentes/${s.incidente.id}`}>{s.incidente.referencia}</Link>
                {' · '}
                {s.incidente.categoria.nombre ?? s.incidente.categoria.id}
                {s.incidente.distrito ? ` · ${s.incidente.distrito.nombre ?? s.incidente.distrito.id}` : ''}
              </span>
              <span className="metadatos">
                {textoCercania(s)} · {ESTADO[s.incidente.estado] ?? s.incidente.estado} · registrado {fecha(s.incidente.registradoEn)}
              </span>
              {puedeVincular ? (
                <div className="acciones-tarjeta">
                  <Boton variante="secundario" onClick={() => setVincular(s)}>
                    Vincular a este caso
                  </Boton>
                  <button type="button" className="text-button" onClick={() => setDescartar(s)}>
                    No es el mismo hecho
                  </button>
                </div>
              ) : null}
            </li>
          ))}
        </ul>
      )}
      {vincular ? (
        <DialogoVinculo
          resumen={resumen}
          referenciaInicial={vincular.incidente.referencia}
          onCerrar={() => setVincular(null)}
          onResultado={(texto) => {
            setVincular(null);
            onActualizado(texto);
          }}
        />
      ) : null}
      {descartar ? (
        <DialogoDescarte resumen={resumen} sugerencia={descartar} onCerrar={() => setDescartar(null)} onDescartada={() => descartada(descartar)} />
      ) : null}
    </section>
  );
}

const MENSAJES_DESCARTE: Readonly<Record<string, string>> = {
  NO_RESPONSABLE: 'Solo el responsable de la institución principal puede descartar la sugerencia.',
  SUGERENCIA_NO_PENDIENTE: 'La sugerencia ya fue revisada o dejó de aplicar. Recarga el caso.',
};

function DialogoDescarte({ resumen, sugerencia, onCerrar, onDescartada }: {
  resumen: ResumenIncidente;
  sugerencia: SugerenciaDuplicado;
  onCerrar: () => void;
  onDescartada: () => void;
}) {
  const { expirar } = useSesion();
  const idTitulo = useId();
  const [motivo, setMotivo] = useState('');
  const [error, setError] = useState<string | undefined>(undefined);
  const [enviando, setEnviando] = useState(false);
  const [fallo, setFallo] = useState<string | null>(null);

  async function enviar(e: FormEvent) {
    e.preventDefault();
    if (enviando) return;
    if (largo(motivo) < 10 || largo(motivo) > 500) return setError('Escribe un motivo de 10 a 500 caracteres.');
    setError(undefined);
    setEnviando(true);
    setFallo(null);
    const r = await api.descartarSugerencia(resumen.id, sugerencia.id, motivo.trim());
    setEnviando(false);
    if (r.tipo === 'ok') return onDescartada();
    if (r.tipo === 'error' && r.estado === 401) return expirar();
    if (r.tipo === 'error' && r.estado === 400) return setError(r.campos?.motivo ?? 'Revisa el motivo.');
    if (r.tipo === 'error' && r.codigo && MENSAJES_DESCARTE[r.codigo]) return setFallo(MENSAJES_DESCARTE[r.codigo]!);
    if (r.tipo === 'error' && r.estado === 404) return setFallo('La sugerencia ya no está disponible para tu sede.');
    setFallo('No pudimos descartar la sugerencia. Inténtalo de nuevo.');
  }

  return (
    <Dialogo tituloId={idTitulo} ocupado={enviando} onCerrar={onCerrar}>
      <form className="form-grid compact" onSubmit={(e) => void enviar(e)} aria-labelledby={idTitulo} noValidate>
        <h3 id={idTitulo} className="form-grid__completo">
          {sugerencia.incidente.referencia} no es el mismo hecho
        </h3>
        <p className="form-grid__completo nota-panel">
          La sugerencia dejará de mostrarse en ambos casos y no volverá a proponerse. No cambia el estado ni el historial de ninguno.
        </p>
        {fallo ? (
          <div className="form-grid__completo" role="status">
            <Mensaje tipo="error" titulo="No se descartó la sugerencia">{fallo}</Mensaje>
          </div>
        ) : null}
        <Campo
          etiqueta="Motivo"
          ayuda="Entre 10 y 500 caracteres. Queda registrado con tu cuenta."
          value={motivo}
          maxLength={500}
          onChange={(e) => setMotivo(e.target.value)}
          error={error}
          required
        />
        <div className="acciones-tarjeta form-grid__completo">
          <Boton type="submit" cargando={enviando}>
            Descartar sugerencia
          </Boton>
          <Boton variante="secundario" onClick={onCerrar} disabled={enviando}>
            Cancelar
          </Boton>
        </div>
      </form>
    </Dialogo>
  );
}
