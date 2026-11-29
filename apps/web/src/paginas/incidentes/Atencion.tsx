import { useEffect, useId, useState, type FormEvent } from 'react';
import {
  api,
  type AccionAtencion,
  type CategoriaCatalogo,
  type EstadoIncidente,
  type Prioridad,
  type ResultadoCierre,
  type ResumenIncidente,
  type Verificacion,
} from '../../api/cliente';
import { Boton } from '../../componentes/Boton';
import { Campo, CampoSeleccion } from '../../componentes/Campo';
import { Dialogo } from '../../componentes/Dialogo';
import { GrupoOpciones } from '../../componentes/GrupoOpciones';
import { Icono } from '../../componentes/iconos';
import { Mensaje } from '../../componentes/Mensaje';
import { useSesion } from '../../sesion/SesionContexto';
import { CONFLICTO_ATENCION, ESTADO, fecha, INSTITUCION, PRIORIDAD, RESULTADO, textoHistorial, VERIFICACION } from './etiquetas';
import { BloquePublicacion } from './Publicacion';

/**
 * Atencion institucional en el resumen del operador (P6, spec `web/bandeja-incidentes`). Composicion
 * `panel`/`kv`/`estados`/`linea-tiempo` y componentes compartidos, sin estilos locales.
 */

type Dialogo = 'cerrar_atendido' | 'descartar' | 'verificar' | 'vincular' | 'priorizar' | 'corregir_categoria' | null;

const largo = (t: string) => [...t.trim()].length;

const ESTADOS_RECORRIDO: readonly EstadoIncidente[] =['REGISTRADO', 'EN_REVISION', 'EN_ATENCION', 'CERRADO'];

/** Recorrido de los cuatro estados con el actual marcado (texto e icono, nunca solo color). */
function Recorrido({ estado }: { estado: EstadoIncidente }) {
  const actual = ESTADOS_RECORRIDO.indexOf(estado);
  return (
    <ol className="estados" aria-label="Recorrido del incidente">
      {ESTADOS_RECORRIDO.map((e, i) => (
        <li key={e} className={i === actual ? 'pill pill--actual' : 'pill'} aria-current={i === actual ? 'step' : undefined}>
          <Icono nombre={i < actual ? 'exito' : i === actual ? 'info' : 'reloj'} />
          {ESTADO[e]}
          {i === actual ? <span className="solo-lectores"> (estado actual)</span> : null}
        </li>
      ))}
    </ol>
  );
}

const CONTROLES: readonly { readonly accion: AccionAtencion; readonly dialogo: Exclude<Dialogo, null>; readonly etiqueta: string; readonly efecto: string }[] = [
  { accion: 'verificar', dialogo: 'verificar', etiqueta: 'Registrar verificación', efecto: 'Indica si se confirmó el hecho. Al marcarlo verificado se publica en el mapa ciudadano con su ubicación.' },
  { accion: 'priorizar', dialogo: 'priorizar', etiqueta: 'Revisar prioridad', efecto: 'Confirma, eleva o reduce la etiqueta. No cambia el orden de llegada.' },
  {
    accion: 'corregir_categoria',
    dialogo: 'corregir_categoria',
    etiqueta: 'Corregir categoría',
    efecto: 'Si el ciudadano eligió una categoría equivocada, corrígela con motivo. Recalcula las instituciones que participan.',
  },
  { accion: 'vincular', dialogo: 'vincular', etiqueta: 'Vincular como duplicado', efecto: 'Si otro reporte describe el mismo hecho, este se atenderá desde aquel.' },
];

/**
 * Atencion institucional en el resumen del operador (P6, spec `web/bandeja-incidentes`). Muestra el
 * recorrido de estados, una sola accion principal segun el estado con su efecto, «Descartar» como
 * accion secundaria y un «Control del caso» plegable (como el «Abrir control» de Incidents.jsx del
 * origen) para verificacion, prioridad y duplicados. Solo ofrece lo que la API permite.
 */
export function BloqueAtencion({
  resumen,
  onActualizado,
  onSinAcceso,
}: {
  resumen: ResumenIncidente;
  onActualizado: (aviso: string) => void;
  /** Consolidacion 4: la sede del operador perdio la competencia tras corregir la categoria. */
  onSinAcceso?: (aviso: string) => void;
}) {
  const { expirar } = useSesion();
  const a = resumen.atencion;
  const categorias = useCategorias(Boolean(a && (a.accionesPermitidas.includes('corregir_categoria') || a.historial.some((h) => h.accion === 'categoria'))));
  const nombres = new Map(categorias.map((c) => [c.id, c.nombre]));
  const [enviando, setEnviando] = useState(false);
  const [fallo, setFallo] = useState<string | null>(null);
  const [dialogo, setDialogo] = useState<Dialogo>(null);
  const [controlAbierto, setControlAbierto] = useState(false);
  const [historialAbierto, setHistorialAbierto] = useState(false);
  const idControl = useId();
  const idHistorial = useId();
  if (!a) return null;
  const puede = (accion: AccionAtencion) => a.accionesPermitidas.includes(accion);

  async function tomar() {
    if (enviando) return;
    setEnviando(true);
    setFallo(null);
    const r = await api.asumirCaso(resumen.id);
    setEnviando(false);
    if (r.tipo === 'ok') return onActualizado(r.datos.estado === 'EN_REVISION' && resumen.estado === 'REGISTRADO' ? 'Tomaste el caso. El incidente pasó a revisión.' : 'Tomaste el caso.');
    if (r.tipo === 'error' && r.estado === 401) return expirar();
    if (r.tipo === 'error' && r.codigo && CONFLICTO_ATENCION[r.codigo]) return onActualizado(CONFLICTO_ATENCION[r.codigo]!);
    setFallo('No pudimos tomar el caso. Revisa tu conexión e inténtalo de nuevo.');
  }

  async function iniciar() {
    if (enviando) return;
    setEnviando(true);
    setFallo(null);
    const r = await api.transicionar(resumen.id, { accion: 'iniciar_atencion', estadoEsperado: resumen.estado });
    setEnviando(false);
    if (r.tipo === 'ok') return onActualizado('Atención iniciada. No acredita llegada al lugar.');
    if (r.tipo === 'error' && r.estado === 401) return expirar();
    if (r.tipo === 'error' && r.codigo && CONFLICTO_ATENCION[r.codigo]) return onActualizado(CONFLICTO_ATENCION[r.codigo]!);
    setFallo('No pudimos iniciar la atención. Inténtalo de nuevo.');
  }

  // Una sola accion principal segun el estado, con la frase que explica su efecto.
  const principal = puede('asumir')
    ? {
        texto: 'Tomar el caso',
        efecto:
          resumen.papel === 'principal' && resumen.estado === 'REGISTRADO'
            ? 'Tu sede ya recibió este caso. Tómalo para gestionarlo: pasará a revisión y tu sede verá que lo atiendes.'
            : 'Tu sede ya recibió este caso. Tómalo para registrar la participación de tu institución.',
        accion: () => void tomar(),
      }
    : puede('iniciar_atencion')
      ? {
          texto: 'Iniciar atención',
          efecto: 'Cuando tu institución empiece a gestionar el caso, inicia la atención. No equivale a llegar al lugar.',
          accion: () => void iniciar(),
        }
      : puede('cerrar_atendido')
        ? {
            texto: 'Cerrar como atendido',
            efecto: 'Cuando la atención termine, ciérralo con un resumen para quien reportó.',
            accion: () => setDialogo('cerrar_atendido'),
          }
        : null;

  const sinAccion = resumen.estado === 'CERRADO'
    ? `Caso cerrado${resumen.resultado ? `: ${RESULTADO[resumen.resultado].toLowerCase()}` : ''}.`
    : resumen.vinculado
      ? 'Vinculado a otro reporte del mismo hecho: se atiende desde el incidente principal.'
      : a.responsable.asignado && !a.responsable.esUsted
        ? 'Otro operador de tu institución es responsable de este caso.'
        : a.responsable.asignado && resumen.papel !== 'principal'
          ? 'Tu institución participa como apoyo; la institución principal coordina y cierra el caso.'
          : null;

  const automatica = a.responsable.asignado && a.responsable.automatica;
  const controles = CONTROLES.filter((c) => puede(c.accion));
  // P7: la publicacion se muestra a la principal (publicar, retirar o su estado) dentro del control.
  const conPublicacion = Boolean(a.publicacion) && resumen.papel === 'principal';
  const ultimo = a.historial.at(-1);

  return (
    <section className="panel" aria-labelledby="titulo-atencion">
      <div className="panel-heading">
        <div>
          <span className="eyebrow">Atención</span>
          <h2 id="titulo-atencion">Responsable y estado</h2>
        </div>
        <ul className="estados" aria-label="Verificación y prioridad">
          <li className="pill">
            <Icono nombre={resumen.verificacion === 'VERIFICADO' ? 'exito' : resumen.verificacion === 'NO_VERIFICADO' ? 'aviso' : 'reloj'} />
            {VERIFICACION[resumen.verificacion]}
          </li>
          <li className={`priority-badge ${PRIORIDAD[resumen.prioridad].clase}`}>
            <Icono nombre={PRIORIDAD[resumen.prioridad].icono} />
            {PRIORIDAD[resumen.prioridad].texto}
          </li>
        </ul>
      </div>
      <Recorrido estado={resumen.estado} />
      {fallo ? (
        <div role="status">
          <Mensaje tipo="error" titulo="No se completó la acción">{fallo}</Mensaje>
        </div>
      ) : null}
      <dl className="kv">
        <dt>Responsable de tu institución</dt>
        <dd>
          {a.responsable.asignado
            ? a.responsable.esUsted
              ? `Tú, desde ${fecha(a.responsable.desde)}${automatica ? ' (asignado automáticamente: eres el único operador activo de tu sede)' : ''}`
              : `${a.responsable.nombre ?? 'Otro operador'}, desde ${fecha(a.responsable.desde)}`
            : 'Nadie ha tomado el caso todavía'}
        </dd>
        <dt>Instituciones con responsable</dt>
        <dd>{a.institucionesConResponsable.length ? a.institucionesConResponsable.map((i) => INSTITUCION[i]).join(', ') : 'Ninguna'}</dd>
      </dl>

      {principal ? (
        <div className="siguiente-paso">
          <h3 className="subtitulo-panel">Siguiente paso</h3>
          <p className="nota-panel">{principal.efecto}</p>
          <div className="acciones-tarjeta">
            <Boton onClick={principal.accion} cargando={enviando}>
              {principal.texto}
            </Boton>
            {puede('descartar') ? (
              <span className="nota-panel">
                ¿No corresponde?{' '}
                <button type="button" className="text-button danger" onClick={() => setDialogo('descartar')} disabled={enviando}>
                  Descartar
                </button>
              </span>
            ) : null}
          </div>
        </div>
      ) : sinAccion ? (
        <p className="nota-panel">{sinAccion}</p>
      ) : null}

      {controles.length || conPublicacion ? (
        <>
          <button
            type="button"
            className="text-button"
            aria-expanded={controlAbierto}
            aria-controls={idControl}
            onClick={() => setControlAbierto((v) => !v)}
          >
            {controlAbierto ? '▾' : '▸'} Control del caso
          </button>
          <ul id={idControl} hidden={!controlAbierto} className="cards cards--respuestas" aria-label="Control del caso">
            {controles.map((c) => (
              <li key={c.accion} className="mini-card">
                <span>{c.efecto}</span>
                <Boton variante="secundario" onClick={() => setDialogo(c.dialogo)} disabled={enviando}>
                  {c.etiqueta}
                </Boton>
              </li>
            ))}
            <BloquePublicacion resumen={resumen} onActualizado={onActualizado} />
          </ul>
        </>
      ) : null}

      {ultimo ? (
        <div>
          <button
            type="button"
            className="text-button"
            aria-expanded={historialAbierto}
            aria-controls={idHistorial}
            onClick={() => setHistorialAbierto((v) => !v)}
          >
            {historialAbierto ? '▾' : '▸'} Historial operativo ({a.historial.length})
          </button>
          {!historialAbierto ? (
            <p className="metadatos">
              Último: <span>{textoHistorial(ultimo, nombres)}</span> · {fecha(ultimo.instante)}
            </p>
          ) : null}
          {historialAbierto ? (
          <ol id={idHistorial} className="linea-tiempo" aria-label="Historial operativo, del más antiguo al más reciente">
            {a.historial.map((h, i) => (
              <li key={`${h.instante}-${i}`}>
                <span className="linea-tiempo__titulo">{textoHistorial(h, nombres)}</span>
                <span className="metadatos">{fecha(h.instante)}</span>
                {h.motivo ? <p className="linea-tiempo__motivo">Motivo: {h.motivo}</p> : null}
              </li>
            ))}
          </ol>
          ) : null}
        </div>
      ) : null}

      {dialogo === 'verificar' ? (
        <DialogoVerificacion
          resumen={resumen}
          onCerrar={() => setDialogo(null)}
          onResultado={(aviso) => {
            setDialogo(null);
            onActualizado(aviso);
          }}
        />
      ) : null}
      {dialogo === 'priorizar' ? (
        <DialogoPrioridad
          resumen={resumen}
          onCerrar={() => setDialogo(null)}
          onResultado={(aviso) => {
            setDialogo(null);
            onActualizado(aviso);
          }}
        />
      ) : null}
      {dialogo === 'corregir_categoria' ? (
        <DialogoCategoria
          resumen={resumen}
          categorias={categorias}
          onCerrar={() => setDialogo(null)}
          onResultado={(aviso, conservaAcceso) => {
            setDialogo(null);
            if (!conservaAcceso && onSinAcceso) onSinAcceso(aviso);
            else onActualizado(aviso);
          }}
        />
      ) : null}
      {dialogo === 'vincular' ? (
        <DialogoVinculo
          resumen={resumen}
          onCerrar={() => setDialogo(null)}
          onResultado={(aviso) => {
            setDialogo(null);
            onActualizado(aviso);
          }}
        />
      ) : null}
      {dialogo === 'cerrar_atendido' || dialogo === 'descartar' ? (
        <DialogoCierre
          resumen={resumen}
          resultado={dialogo === 'cerrar_atendido' ? 'ATENDIDO' : 'DESCARTADO'}
          onCerrar={() => setDialogo(null)}
          onResultado={(aviso) => {
            setDialogo(null);
            onActualizado(aviso);
          }}
        />
      ) : null}
    </section>
  );
}

function DialogoCierre({ resumen, resultado, onCerrar, onResultado }: {
  resumen: ResumenIncidente;
  resultado: ResultadoCierre;
  onCerrar: () => void;
  onResultado: (aviso: string) => void;
}) {
  const { expirar } = useSesion();
  const idTitulo = useId();
  const [motivo, setMotivo] = useState('');
  const [resumenCiudadano, setResumenCiudadano] = useState('');
  const [errores, setErrores] = useState<Record<string, string>>({});
  const [enviando, setEnviando] = useState(false);
  const [fallo, setFallo] = useState<string | null>(null);

  async function enviar(e: FormEvent) {
    e.preventDefault();
    if (enviando) return;
    const locales: Record<string, string> = {};
    if (largo(motivo) < 10 || largo(motivo) > 500) locales.motivo = 'Escribe un motivo de 10 a 500 caracteres.';
    if (largo(resumenCiudadano) < 10 || largo(resumenCiudadano) > 300) locales.resumenCiudadano = 'Escribe un resumen de 10 a 300 caracteres.';
    setErrores(locales);
    if (Object.keys(locales).length) return;
    setEnviando(true);
    setFallo(null);
    const r = await api.transicionar(resumen.id, {
      accion: 'cerrar',
      estadoEsperado: resumen.estado,
      resultado,
      motivo: motivo.trim(),
      resumenCiudadano: resumenCiudadano.trim(),
    });
    setEnviando(false);
    if (r.tipo === 'ok') return onResultado(resultado === 'ATENDIDO' ? 'Caso cerrado como atendido.' : 'Caso descartado.');
    if (r.tipo === 'error' && r.estado === 401) return expirar();
    if (r.tipo === 'error' && r.estado === 400) return setErrores(r.campos ?? { motivo: 'Revisa los datos.' });
    if (r.tipo === 'error' && r.codigo && CONFLICTO_ATENCION[r.codigo]) return onResultado(CONFLICTO_ATENCION[r.codigo]!);
    setFallo('No pudimos cerrar el caso. Revisa tu conexión e inténtalo de nuevo; no se duplicará.');
  }

  return (
    <Dialogo tituloId={idTitulo} ocupado={enviando} onCerrar={onCerrar}>
      <form className="form-grid compact" onSubmit={(e) => void enviar(e)} aria-labelledby={idTitulo} noValidate>
        <h3 id={idTitulo} className="form-grid__completo">
          {resultado === 'ATENDIDO' ? 'Cerrar como atendido' : 'Descartar'} {resumen.referencia}
        </h3>
        {resultado === 'DESCARTADO' ? (
          <p className="form-grid__completo nota-panel">
            Descartar cierra el caso sin atención. No descartes por falta de foto, respuestas desconocidas o falta temporal de cobertura.
          </p>
        ) : null}
        {fallo ? (
          <div className="form-grid__completo" role="status">
            <Mensaje tipo="error" titulo="No se cerró el caso">{fallo}</Mensaje>
          </div>
        ) : null}
        <Campo
          etiqueta="Motivo interno"
          ayuda="Entre 10 y 500 caracteres. Solo lo ve tu institución; queda registrado con tu cuenta."
          value={motivo}
          maxLength={500}
          onChange={(e) => setMotivo(e.target.value)}
          error={errores.motivo}
          required
        />
        <Campo
          etiqueta="Resumen para el ciudadano"
          ayuda="Entre 10 y 300 caracteres. Lo verá quien reportó, sin tu nombre."
          value={resumenCiudadano}
          maxLength={300}
          onChange={(e) => setResumenCiudadano(e.target.value)}
          error={errores.resumenCiudadano}
          required
        />
        <div className="form-grid__completo mini-card" aria-live="polite">
          <span className="eyebrow">Lo que verá el ciudadano</span>
          <strong>{resultado === 'ATENDIDO' ? 'Atendido' : 'Descartado'}</strong>
          <span>{resumenCiudadano.trim() || 'Escribe el resumen para ver cómo quedará.'}</span>
        </div>
        <div className="acciones-tarjeta form-grid__completo">
          <Boton type="submit" cargando={enviando}>
            {resultado === 'ATENDIDO' ? 'Cerrar como atendido' : 'Descartar caso'}
          </Boton>
          <Boton variante="secundario" onClick={onCerrar} disabled={enviando}>
            Cancelar
          </Boton>
        </div>
      </form>
    </Dialogo>
  );
}

const VALORES_VERIFICACION: readonly (readonly [Exclude<Verificacion, 'SIN_VERIFICAR'>, string])[] = [
  ['VERIFICADO', 'Verificado'],
  ['NO_VERIFICADO', 'No verificado'],
];

function DialogoVerificacion({ resumen, onCerrar, onResultado }: { resumen: ResumenIncidente; onCerrar: () => void; onResultado: (aviso: string) => void }) {
  const { expirar } = useSesion();
  const idTitulo = useId();
  const [valor, setValor] = useState<Exclude<Verificacion, 'SIN_VERIFICAR'> | null>(null);
  const [motivo, setMotivo] = useState('');
  const [errores, setErrores] = useState<Record<string, string>>({});
  const [enviando, setEnviando] = useState(false);
  const [fallo, setFallo] = useState<string | null>(null);

  async function enviar(e: FormEvent) {
    e.preventDefault();
    if (enviando) return;
    const locales: Record<string, string> = {};
    if (!valor) locales.valor = 'Elige verificado o no verificado.';
    if (largo(motivo) < 10 || largo(motivo) > 500) locales.motivo = 'Escribe un motivo de 10 a 500 caracteres.';
    setErrores(locales);
    if (Object.keys(locales).length || !valor) return;
    setEnviando(true);
    setFallo(null);
    const r = await api.verificar(resumen.id, { valor, motivo: motivo.trim(), estadoEsperado: resumen.estado });
    setEnviando(false);
    if (r.tipo === 'ok') return onResultado(`Verificación registrada: ${VERIFICACION[r.datos.verificacion].toLowerCase()}.`);
    if (r.tipo === 'error' && r.estado === 401) return expirar();
    if (r.tipo === 'error' && r.estado === 400) return setErrores(r.campos ?? { motivo: 'Revisa los datos.' });
    if (r.tipo === 'error' && r.codigo && CONFLICTO_ATENCION[r.codigo]) return onResultado(CONFLICTO_ATENCION[r.codigo]!);
    setFallo('No pudimos registrar la verificación. Inténtalo de nuevo.');
  }

  return (
    <Dialogo tituloId={idTitulo} ocupado={enviando} onCerrar={onCerrar}>
      <form className="form-grid compact" onSubmit={(e) => void enviar(e)} aria-labelledby={idTitulo} noValidate>
        <h3 id={idTitulo} className="form-grid__completo">
          Verificación de {resumen.referencia}
        </h3>
        <p className="form-grid__completo nota-panel">
          La verificación no cambia el estado ni es requisito para cerrar. Marcarlo verificado lo publica en el mapa ciudadano con la
          ubicación exacta del reporte, sin descripción, fotos ni datos de quien reportó. Si el lugar puede identificar a la víctima, reserva
          el caso. Marcarlo no verificado lo retira del mapa.
        </p>
        {fallo ? (
          <div className="form-grid__completo" role="status">
            <Mensaje tipo="error" titulo="No se registró la verificación">{fallo}</Mensaje>
          </div>
        ) : null}
        <div className="form-grid__completo">
          <GrupoOpciones leyenda="¿Se verificó el hecho?" opciones={VALORES_VERIFICACION} valor={valor} alCambiar={setValor} error={errores.valor} deshabilitado={enviando} />
        </div>
        <Campo
          etiqueta="Motivo"
          ayuda="Entre 10 y 500 caracteres. Queda registrado con tu cuenta."
          value={motivo}
          maxLength={500}
          onChange={(e) => setMotivo(e.target.value)}
          error={errores.motivo}
          required
        />
        <div className="acciones-tarjeta form-grid__completo">
          <Boton type="submit" cargando={enviando}>
            Registrar verificación
          </Boton>
          <Boton variante="secundario" onClick={onCerrar} disabled={enviando}>
            Cancelar
          </Boton>
        </div>
      </form>
    </Dialogo>
  );
}

/** Vinculacion como duplicado (P6 grupo B). Consolidacion 5: la sugerencia la abre con la referencia completada. */
export function DialogoVinculo({ resumen, referenciaInicial = '', onCerrar, onResultado }: {
  resumen: ResumenIncidente;
  referenciaInicial?: string;
  onCerrar: () => void;
  onResultado: (aviso: string) => void;
}) {
  const { expirar } = useSesion();
  const idTitulo = useId();
  const [referencia, setReferencia] = useState(referenciaInicial);
  const [motivo, setMotivo] = useState('');
  const [errores, setErrores] = useState<Record<string, string>>({});
  const [enviando, setEnviando] = useState(false);
  const [fallo, setFallo] = useState<string | null>(null);

  async function enviar(e: FormEvent) {
    e.preventDefault();
    if (enviando) return;
    const locales: Record<string, string> = {};
    if (!referencia.trim()) locales.referenciaPrincipal = 'Escribe la referencia del incidente principal.';
    if (largo(motivo) < 10 || largo(motivo) > 500) locales.motivo = 'Escribe un motivo de 10 a 500 caracteres.';
    setErrores(locales);
    if (Object.keys(locales).length) return;
    setEnviando(true);
    setFallo(null);
    const r = await api.vincularDuplicado(resumen.id, referencia.trim(), motivo.trim());
    setEnviando(false);
    if (r.tipo === 'ok') return onResultado('Incidente vinculado. Se atenderá desde el incidente principal.');
    if (r.tipo === 'error' && r.estado === 401) return expirar();
    if (r.tipo === 'error' && r.estado === 400) return setErrores(r.campos ?? { motivo: 'Revisa los datos.' });
    if (r.tipo === 'error' && r.estado === 404) return setFallo('No encontramos ese incidente entre los de tu sede.');
    if (r.tipo === 'error' && r.codigo === 'VINCULO_NO_PERMITIDO') return setFallo(CONFLICTO_ATENCION.VINCULO_NO_PERMITIDO!);
    if (r.tipo === 'error' && r.codigo && CONFLICTO_ATENCION[r.codigo]) return onResultado(CONFLICTO_ATENCION[r.codigo]!);
    setFallo('No pudimos vincular el incidente. Inténtalo de nuevo.');
  }

  return (
    <Dialogo tituloId={idTitulo} ocupado={enviando} onCerrar={onCerrar}>
      <form className="form-grid compact" onSubmit={(e) => void enviar(e)} aria-labelledby={idTitulo} noValidate>
        <h3 id={idTitulo} className="form-grid__completo">
          Vincular {resumen.referencia} como duplicado
        </h3>
        <p className="form-grid__completo nota-panel">
          La vinculación coordina la atención del mismo hecho. No descarta el reporte ni comparte datos entre quienes reportaron.
        </p>
        {fallo ? (
          <div className="form-grid__completo" role="status">
            <Mensaje tipo="error" titulo="No se vinculó el incidente">{fallo}</Mensaje>
          </div>
        ) : null}
        <Campo
          etiqueta="Referencia del incidente principal"
          ayuda="Por ejemplo, INC-7K3M9-Q2TXA. Debe estar abierto y en la bandeja de tu sede."
          value={referencia}
          maxLength={40}
          onChange={(e) => setReferencia(e.target.value)}
          error={errores.referenciaPrincipal}
          required
        />
        <Campo
          etiqueta="Motivo"
          ayuda="Entre 10 y 500 caracteres. Queda registrado con tu cuenta."
          value={motivo}
          maxLength={500}
          onChange={(e) => setMotivo(e.target.value)}
          error={errores.motivo}
          required
        />
        <div className="acciones-tarjeta form-grid__completo">
          <Boton type="submit" cargando={enviando}>
            Vincular
          </Boton>
          <Boton variante="secundario" onClick={onCerrar} disabled={enviando}>
            Cancelar
          </Boton>
        </div>
      </form>
    </Dialogo>
  );
}

const VALORES_PRIORIDAD: readonly (readonly [Exclude<Prioridad, 'SIN_EVALUAR'>, string])[] = [
  ['NORMAL', 'Normal'],
  ['ALTA', 'Alta'],
  ['URGENTE', 'Urgente'],
];

function DialogoPrioridad({ resumen, onCerrar, onResultado }: { resumen: ResumenIncidente; onCerrar: () => void; onResultado: (aviso: string) => void }) {
  const { expirar } = useSesion();
  const idTitulo = useId();
  const [valor, setValor] = useState<Exclude<Prioridad, 'SIN_EVALUAR'> | null>(resumen.prioridad === 'SIN_EVALUAR' ? null : resumen.prioridad);
  const [motivo, setMotivo] = useState('');
  const [errores, setErrores] = useState<Record<string, string>>({});
  const [enviando, setEnviando] = useState(false);
  const [fallo, setFallo] = useState<string | null>(null);

  async function enviar(e: FormEvent) {
    e.preventDefault();
    if (enviando) return;
    const locales: Record<string, string> = {};
    if (!valor) locales.valor = 'Elige Normal, Alta o Urgente.';
    if (largo(motivo) < 10 || largo(motivo) > 500) locales.motivo = 'Escribe un motivo de 10 a 500 caracteres.';
    setErrores(locales);
    if (Object.keys(locales).length || !valor) return;
    setEnviando(true);
    setFallo(null);
    const r = await api.revisarPrioridad(resumen.id, valor, motivo.trim());
    setEnviando(false);
    if (r.tipo === 'ok') return onResultado(`Prioridad revisada: ${PRIORIDAD[r.datos.prioridad].texto}. La bandeja mantiene el orden de llegada.`);
    if (r.tipo === 'error' && r.estado === 401) return expirar();
    if (r.tipo === 'error' && r.estado === 400) return setErrores(r.campos ?? { motivo: 'Revisa los datos.' });
    if (r.tipo === 'error' && r.codigo && CONFLICTO_ATENCION[r.codigo]) return onResultado(CONFLICTO_ATENCION[r.codigo]!);
    setFallo('No pudimos revisar la prioridad. Inténtalo de nuevo.');
  }

  return (
    <Dialogo tituloId={idTitulo} ocupado={enviando} onCerrar={onCerrar}>
      <form className="form-grid compact" onSubmit={(e) => void enviar(e)} aria-labelledby={idTitulo} noValidate>
        <h3 id={idTitulo} className="form-grid__completo">
          Revisar prioridad de {resumen.referencia}
        </h3>
        <p className="form-grid__completo nota-panel">
          Vigente: {PRIORIDAD[resumen.prioridad].texto}
          {resumen.prioridadOrigen === 'propuesta' ? ' (propuesta por la categoría)' : resumen.prioridadOrigen === 'revisada' ? ' (revisada)' : ''}. No es triaje
          clínico ni cambia el orden de llegada de la bandeja.
        </p>
        {fallo ? (
          <div className="form-grid__completo" role="status">
            <Mensaje tipo="error" titulo="No se revisó la prioridad">{fallo}</Mensaje>
          </div>
        ) : null}
        <div className="form-grid__completo">
          <GrupoOpciones leyenda="Prioridad" opciones={VALORES_PRIORIDAD} valor={valor} alCambiar={setValor} error={errores.valor} deshabilitado={enviando} />
        </div>
        <Campo
          etiqueta="Motivo"
          ayuda="Entre 10 y 500 caracteres. Queda registrado con tu cuenta."
          value={motivo}
          maxLength={500}
          onChange={(e) => setMotivo(e.target.value)}
          error={errores.motivo}
          required
        />
        <div className="acciones-tarjeta form-grid__completo">
          <Boton type="submit" cargando={enviando}>
            Guardar prioridad
          </Boton>
          <Boton variante="secundario" onClick={onCerrar} disabled={enviando}>
            Cancelar
          </Boton>
        </div>
      </form>
    </Dialogo>
  );
}

/** Catalogo de categorias (solo cuando hace falta); un fallo deja la lista vacia y se muestran identificadores. */
function useCategorias(necesario: boolean): readonly CategoriaCatalogo[] {
  const [lista, setLista] = useState<readonly CategoriaCatalogo[]>([]);
  useEffect(() => {
    if (!necesario) return;
    const control = new AbortController();
    api
      .categorias(control.signal)
      .then((r) => {
        if (r.tipo === 'ok') setLista(r.datos.categorias);
      })
      .catch(() => undefined);
    return () => control.abort();
  }, [necesario]);
  return lista;
}

/**
 * Correccion de categoria (consolidacion 4, RF11): categoria activa distinta de la vigente y motivo.
 * Una sola solicitud; si la sede pierde la competencia, el resumen deja de mostrarse.
 */
function DialogoCategoria({ resumen, categorias, onCerrar, onResultado }: {
  resumen: ResumenIncidente;
  categorias: readonly CategoriaCatalogo[];
  onCerrar: () => void;
  onResultado: (aviso: string, conservaAcceso: boolean) => void;
}) {
  const { expirar } = useSesion();
  const idTitulo = useId();
  const [categoriaId, setCategoriaId] = useState('');
  const [motivo, setMotivo] = useState('');
  const [errores, setErrores] = useState<Record<string, string>>({});
  const [enviando, setEnviando] = useState(false);
  const [fallo, setFallo] = useState<string | null>(null);
  const opciones = categorias.filter((c) => c.activa && c.id !== resumen.categoria.id);

  async function enviar(e: FormEvent) {
    e.preventDefault();
    if (enviando) return;
    const locales: Record<string, string> = {};
    if (!categoriaId) locales.categoriaId = 'Elige la categoría correcta.';
    if (largo(motivo) < 10 || largo(motivo) > 500) locales.motivo = 'Escribe un motivo de 10 a 500 caracteres.';
    setErrores(locales);
    if (Object.keys(locales).length) return;
    setEnviando(true);
    setFallo(null);
    const r = await api.corregirCategoria(resumen.id, categoriaId, motivo.trim());
    setEnviando(false);
    if (r.tipo === 'ok') {
      const nombre = categorias.find((c) => c.id === r.datos.categoria)?.nombre ?? r.datos.categoria;
      return onResultado(
        r.datos.conservaAcceso
          ? `Categoría corregida: ${nombre}. Se recalcularon las instituciones que participan.`
          : `Categoría corregida: ${nombre}. Tu sede ya no es competente para este caso y dejó de verlo.`,
        r.datos.conservaAcceso,
      );
    }
    if (r.tipo === 'error' && r.estado === 401) return expirar();
    if (r.tipo === 'error' && r.estado === 400) return setErrores(r.campos ?? { motivo: 'Revisa los datos.' });
    if (r.tipo === 'error' && r.codigo && CONFLICTO_ATENCION[r.codigo]) return setFallo(CONFLICTO_ATENCION[r.codigo]!);
    setFallo('No pudimos corregir la categoría. Inténtalo de nuevo.');
  }

  return (
    <Dialogo tituloId={idTitulo} ocupado={enviando} onCerrar={onCerrar}>
      <form className="form-grid compact" onSubmit={(e) => void enviar(e)} aria-labelledby={idTitulo} noValidate>
        <h3 id={idTitulo} className="form-grid__completo">
          Corregir categoría de {resumen.referencia}
        </h3>
        <p className="form-grid__completo nota-panel">
          Vigente: {resumen.categoria.nombre ?? resumen.categoria.id}. Corregirla recalcula las instituciones que participan: una sede que
          deja de ser competente pierde el acceso al caso. Una prioridad ya revisada no cambia. El reporte original se conserva.
        </p>
        {fallo ? (
          <div className="form-grid__completo" role="status">
            <Mensaje tipo="error" titulo="No se corrigió la categoría">{fallo}</Mensaje>
          </div>
        ) : null}
        <div className="form-grid__completo">
          <CampoSeleccion
            etiqueta="Categoría correcta"
            value={categoriaId}
            onChange={(e) => setCategoriaId(e.target.value)}
            error={errores.categoriaId}
            disabled={enviando}
            required
          >
            <option value="">Elige una categoría</option>
            {opciones.map((c) => (
              <option key={c.id} value={c.id}>
                {c.nombre}
              </option>
            ))}
          </CampoSeleccion>
        </div>
        <Campo
          etiqueta="Motivo"
          ayuda="Entre 10 y 500 caracteres. Queda registrado con tu cuenta."
          value={motivo}
          maxLength={500}
          onChange={(e) => setMotivo(e.target.value)}
          error={errores.motivo}
          required
        />
        <div className="acciones-tarjeta form-grid__completo">
          <Boton type="submit" cargando={enviando}>
            Guardar categoría
          </Boton>
          <Boton variante="secundario" onClick={onCerrar} disabled={enviando}>
            Cancelar
          </Boton>
        </div>
      </form>
    </Dialogo>
  );
}
