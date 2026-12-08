import { useEffect, useId, useState, type FormEvent } from 'react';
import {
  api,
  type CategoriaCatalogo,
  type DistritoCatalogo,
  type EstadoIncidente,
  type FilaIncidenteAdministrador,
  type FiltroIncidentesAdministrador,
  type Prioridad,
  type ResultadoCierre,
  type Sede,
  type TipoInstitucion,
} from '../../api/cliente';
import { Boton } from '../../componentes/Boton';
import { CampoSeleccion, CampoTextoLargo } from '../../componentes/Campo';
import { Dialogo } from '../../componentes/Dialogo';
import { FalloDeConexion } from '../../componentes/FalloDeConexion';
import { Icono } from '../../componentes/iconos';
import { Mensaje } from '../../componentes/Mensaje';
import { SelectorPeriodo } from '../../componentes/SelectorPeriodo';
import { useSesion } from '../../sesion/SesionContexto';
import { avisoDeError, AvisoAdminMensaje, DialogoMotivo, MOTIVO_MAX, MOTIVO_MIN, motivoInvalido, textoFallo, type AvisoAdmin } from '../administracion/comun';
import { fecha, INSTITUCION, PAPEL, PRIORIDAD } from './etiquetas';
import { EstadoChip, IconoCategoria, Rotulo } from './FilaTarjeta';

/**
 * Incidentes del administrador (cambio panel-admin-reportes-periodo, spec `web/informes-panel`). Lista de
 * metadatos de `GET /panel/admin/incidentes`: sin descripcion, ubicacion, contacto, fotos ni motivos, y sin
 * enlace a un resumen del caso. El administrador no atiende: solo restituye un caso archivado a una sede
 * participante por 30 dias, con motivo, o retira esa restitucion.
 */

/** Estado y resultado efectivos en un solo selector; un resultado implica el cierre. */
const SITUACION: Readonly<Record<string, { readonly texto: string; readonly estado?: EstadoIncidente; readonly resultado?: ResultadoCierre }>> = {
  REGISTRADO: { texto: 'Registrado', estado: 'REGISTRADO' },
  EN_REVISION: { texto: 'En revisión', estado: 'EN_REVISION' },
  EN_ATENCION: { texto: 'En atención', estado: 'EN_ATENCION' },
  CERRADO: { texto: 'Cerrado', estado: 'CERRADO' },
  ATENDIDO: { texto: 'Cerrado – Atendido', resultado: 'ATENDIDO' },
  DESCARTADO: { texto: 'Cerrado – Descartado', resultado: 'DESCARTADO' },
};

interface Filtros {
  readonly desde: string;
  readonly hasta: string;
  readonly situacion: string;
  readonly prioridad: Prioridad | '';
  readonly distritoId: string;
  readonly categoriaId: string;
  readonly institucion: TipoInstitucion | '';
  readonly sedeId: string;
}
const VACIOS: Filtros = { desde: '', hasta: '', situacion: '', prioridad: '', distritoId: '', categoriaId: '', institucion: '', sedeId: '' };

function consulta(f: Filtros, cursor: string | null): FiltroIncidentesAdministrador {
  const s = SITUACION[f.situacion];
  return {
    ...(f.desde && f.hasta ? { desde: f.desde, hasta: f.hasta } : {}),
    estado: s?.estado ?? '',
    resultado: s?.resultado ?? '',
    prioridad: f.prioridad,
    distritoId: f.distritoId,
    categoriaId: f.categoriaId,
    institucion: f.institucion,
    sedeId: f.sedeId,
    cursor,
  };
}

type Carga =
  | { readonly estado: 'cargando' }
  | { readonly estado: 'listo'; readonly elementos: readonly FilaIncidenteAdministrador[]; readonly siguiente: string | null; readonly periodo: { readonly desde: string; readonly hasta: string } }
  | { readonly estado: 'sin-permiso' }
  | { readonly estado: 'invalido' }
  | { readonly estado: 'fallo'; readonly causa: 'red' | 'servicio' };

type Sedes = FilaIncidenteAdministrador['sedes'];
type DialogoAbierto =
  | { readonly tipo: 'restituir'; readonly fila: FilaIncidenteAdministrador }
  | { readonly tipo: 'retirar'; readonly fila: FilaIncidenteAdministrador; readonly sede: Sedes[number] };

const nombreSede = (s: Sedes[number]) => s.nombre ?? 'Sede no disponible';

export function IncidentesAdministrador() {
  const { expirar } = useSesion();
  const idFiltros = useId();
  const idLista = useId();
  const idMasFiltros = useId();
  const [masFiltros, setMasFiltros] = useState(false);
  const [filtros, setFiltros] = useState<Filtros>(VACIOS);
  const [carga, setCarga] = useState<Carga>({ estado: 'cargando' });
  const [intento, setIntento] = useState(0);
  const [cargandoMas, setCargandoMas] = useState(false);
  const [falloMas, setFalloMas] = useState(false);
  const [catalogos, setCatalogos] = useState<{ distritos: readonly DistritoCatalogo[]; categorias: readonly CategoriaCatalogo[]; sedes: readonly Sede[] }>({
    distritos: [],
    categorias: [],
    sedes: [],
  });
  const [dialogo, setDialogo] = useState<DialogoAbierto | null>(null);
  const [aviso, setAviso] = useState<AvisoAdmin | null>(null);

  useEffect(() => {
    const control = new AbortController();
    const s = control.signal;
    void Promise.all([api.distritos(s), api.categoriasAdministrador(s), api.sedes(s)])
      .then(([d, c, se]) =>
        setCatalogos({
          distritos: d.tipo === 'ok' ? d.datos.distritos : [],
          categorias: c.tipo === 'ok' ? c.datos.categorias : [],
          sedes: se.tipo === 'ok' ? se.datos.sedes : [],
        }),
      )
      .catch(() => {
        /* cancelada */
      });
    return () => control.abort();
  }, []);

  useEffect(() => {
    const control = new AbortController();
    api
      .incidentesAdministrador(consulta(filtros, null), control.signal)
      .then((r) => {
        if (r.tipo === 'ok') setCarga({ estado: 'listo', elementos: r.datos.elementos, siguiente: r.datos.siguiente, periodo: r.datos.periodo });
        else if (r.tipo === 'error' && r.estado === 401) expirar();
        else if (r.tipo === 'error' && r.estado === 403) setCarga({ estado: 'sin-permiso' });
        else if (r.tipo === 'error' && r.estado === 422) setCarga({ estado: 'invalido' });
        else setCarga({ estado: 'fallo', causa: r.tipo === 'red' ? 'red' : 'servicio' });
      })
      .catch(() => {
        /* cancelada */
      });
    return () => control.abort();
  }, [filtros, intento, expirar]);

  const cambiar = (f: Partial<Filtros>) => {
    setFalloMas(false);
    setCarga({ estado: 'cargando' });
    setFiltros((x) => ({ ...x, ...f }));
  };
  const recargar = () => {
    setFalloMas(false);
    setCarga({ estado: 'cargando' });
    setIntento((n) => n + 1);
  };

  async function cargarMas() {
    if (carga.estado !== 'listo' || !carga.siguiente || cargandoMas) return;
    setCargandoMas(true);
    setFalloMas(false);
    const r = await api.incidentesAdministrador(consulta(filtros, carga.siguiente));
    setCargandoMas(false);
    if (r.tipo === 'ok') setCarga({ ...carga, elementos: [...carga.elementos, ...r.datos.elementos], siguiente: r.datos.siguiente });
    else if (r.tipo === 'error' && r.estado === 401) expirar();
    else setFalloMas(true);
  }

  /** Aplica a la fila el cambio confirmado por la API, sin volver a pedir la lista. */
  function actualizarSede(incidenteId: string, sedeId: string, cambio: Partial<Sedes[number]>) {
    if (carga.estado !== 'listo') return;
    setCarga({
      ...carga,
      elementos: carga.elementos.map((f) => {
        if (f.id !== incidenteId) return f;
        const sedes = f.sedes.map((s) => (s.id === sedeId ? { ...s, ...cambio } : s));
        return { ...f, sedes, archivado: sedes.some((s) => s.archivado) };
      }),
    });
  }

  async function restituir(fila: FilaIncidenteAdministrador, sedeId: string, motivo: string): Promise<string | null> {
    const r = await api.restituirIncidente(fila.id, sedeId, motivo);
    const sede = fila.sedes.find((s) => s.id === sedeId);
    if (r.tipo === 'ok') {
      setDialogo(null);
      actualizarSede(fila.id, sedeId, { archivado: false, restituidoHasta: r.datos.vigenteHasta, restitucionId: r.datos.id });
      setAviso({
        tipo: 'exito',
        titulo: `${fila.referencia} restituido`,
        texto: `Vuelve al panel de ${sede ? nombreSede(sede) : 'la sede'} hasta el ${fecha(r.datos.vigenteHasta)}. No se reabre: su estado no cambia.`,
      });
      return null;
    }
    if (r.tipo === 'error' && r.codigo === 'RESTITUCION_VIGENTE') return 'Ya hay una restitución vigente en esa sede. Actualiza la lista.';
    if (r.tipo === 'error' && r.codigo === 'INCIDENTE_NO_ARCHIVADO') return 'El caso ya no está archivado en esa sede. Actualiza la lista.';
    if (r.tipo === 'error' && r.codigo === 'SEDE_NO_PARTICIPANTE') return 'Esa sede no participa en el caso.';
    if (r.tipo === 'error' && r.estado === 422) return `Escribe un motivo de ${MOTIVO_MIN} a ${MOTIVO_MAX} caracteres.`;
    const a = avisoDeError(r, expirar);
    if (!a) setDialogo(null);
    return textoFallo(a);
  }

  async function retirar(fila: FilaIncidenteAdministrador, sede: Sedes[number], motivo: string): Promise<string | null> {
    if (!sede.restitucionId) return 'La restitución ya no está vigente. Actualiza la lista.';
    const r = await api.retirarRestitucion(fila.id, sede.restitucionId, motivo);
    if (r.tipo === 'ok') {
      setDialogo(null);
      actualizarSede(fila.id, sede.id, { archivado: true, restituidoHasta: null, restitucionId: null });
      setAviso({ tipo: 'exito', titulo: 'Restitución retirada', texto: `${fila.referencia} vuelve a quedar archivado para ${nombreSede(sede)}.` });
      return null;
    }
    if (r.tipo === 'error' && r.codigo === 'RESTITUCION_INEXISTENTE') return 'La restitución ya venció o se retiró. Actualiza la lista.';
    const a = avisoDeError(r, expirar);
    if (!a) setDialogo(null);
    return textoFallo(a);
  }

  const sedesVisibles = filtros.institucion ? catalogos.sedes.filter((s) => s.institucionId === filtros.institucion) : catalogos.sedes;

  // Filtros de «Más filtros»: cuántos están activos se dice en el botón aunque el bloque esté cerrado.
  const secundarios = [filtros.categoriaId, filtros.institucion].filter(Boolean).length;

  return (
    <div className="page-stack">
      <AvisoAdminMensaje aviso={aviso} onCerrar={() => setAviso(null)} />

      <section className="panel" aria-labelledby={idLista}>
        <div className="panel-heading">
          <div>
            <span className="eyebrow">Área piloto</span>
            <h2 id={idLista}>Incidentes registrados</h2>
          </div>
          <Boton variante="secundario" onClick={recargar} cargando={carga.estado === 'cargando'}>
            <Icono nombre="actualizar" />
            Actualizar
          </Boton>
        </div>
        <p className="campo__ayuda">
          Del más reciente al más antiguo. Solo metadatos: el contenido de los casos cerrados de meses anteriores está en los informes de cada
          sede. «Archivado» indica que ya salió del panel de esa sede.
        </p>

        <div className="filtros-incidentes" role="group" aria-labelledby={idFiltros}>
          <h3 id={idFiltros} className="solo-lectores">
            Periodo y filtros
          </h3>
          <div className="filtros-rejilla filtros-rejilla--analisis">
            <SelectorPeriodo
              etiqueta="Periodo"
              desde={filtros.desde}
              hasta={filtros.hasta}
              maxDias={366}
              vacio="Últimos 30 días"
              onChange={(desde, hasta) => cambiar({ desde, hasta })}
            />
            <CampoSeleccion etiqueta="Distrito" value={filtros.distritoId} onChange={(e) => cambiar({ distritoId: e.target.value })}>
              <option value="">Todos</option>
              {catalogos.distritos.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.nombre}
                </option>
              ))}
            </CampoSeleccion>
            <CampoSeleccion etiqueta="Sede participante" value={filtros.sedeId} onChange={(e) => cambiar({ sedeId: e.target.value })}>
              <option value="">Todas</option>
              {sedesVisibles.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.nombre}
                </option>
              ))}
            </CampoSeleccion>
            <CampoSeleccion etiqueta="Estado" value={filtros.situacion} onChange={(e) => cambiar({ situacion: e.target.value })}>
              <option value="">Todos</option>
              {Object.entries(SITUACION).map(([v, s]) => (
                <option key={v} value={v}>
                  {s.texto}
                </option>
              ))}
            </CampoSeleccion>
            <CampoSeleccion etiqueta="Prioridad" value={filtros.prioridad} onChange={(e) => cambiar({ prioridad: e.target.value as Prioridad | '' })}>
              <option value="">Todas</option>
              {(Object.keys(PRIORIDAD) as Prioridad[]).map((p) => (
                <option key={p} value={p}>
                  {PRIORIDAD[p].texto}
                </option>
              ))}
            </CampoSeleccion>
            <div className="filtros-analisis__acciones">
              <Boton variante="secundario" aria-expanded={masFiltros} aria-controls={idMasFiltros} onClick={() => setMasFiltros((v) => !v)}>
                <Icono nombre="filtro" />
                {masFiltros ? 'Menos filtros' : 'Más filtros'}
                {secundarios ? <span className="filtros-analisis__cuenta"> ({secundarios} activos)</span> : null}
              </Boton>
              <Boton variante="enlace" onClick={() => cambiar(VACIOS)}>
                Limpiar
              </Boton>
            </div>
          </div>
          <div id={idMasFiltros} className="filtros-rejilla filtros-rejilla--analisis filtros-analisis__mas" hidden={!masFiltros}>
            <CampoSeleccion etiqueta="Categoría" value={filtros.categoriaId} onChange={(e) => cambiar({ categoriaId: e.target.value })}>
              <option value="">Todas</option>
              {catalogos.categorias.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nombre}
                </option>
              ))}
            </CampoSeleccion>
            <CampoSeleccion
              etiqueta="Institución principal"
              value={filtros.institucion}
              onChange={(e) => {
                const v = e.target.value as TipoInstitucion | '';
                const sede = catalogos.sedes.find((s) => s.id === filtros.sedeId);
                cambiar({ institucion: v, ...(sede && v && sede.institucionId !== v ? { sedeId: '' } : {}) });
              }}
            >
              <option value="">Todas</option>
              {(Object.keys(INSTITUCION) as TipoInstitucion[]).map((i) => (
                <option key={i} value={i}>
                  {INSTITUCION[i]}
                </option>
              ))}
            </CampoSeleccion>
          </div>
          <p className="filtros-resumen">
            {carga.estado === 'listo'
              ? `Registrados del ${fecha(carga.periodo.desde)} al ${fecha(carga.periodo.hasta)} (hora de Perú; máximo 366 días).`
              : 'Por defecto, los últimos 30 días (máximo 366, hora de Perú).'}
          </p>
        </div>

        {carga.estado === 'listo' && carga.elementos.length > 0 ? (
          <p className="fila-tarjeta__cuenta">
            {carga.siguiente
              ? `${carga.elementos.length} incidentes cargados · hay más con «Cargar más»`
              : `${carga.elementos.length} ${carga.elementos.length === 1 ? 'incidente registrado' : 'incidentes registrados'}`}
          </p>
        ) : null}
        {carga.estado === 'cargando' ? (
          <p role="status" className="pendiente">
            <Icono nombre="reloj" />
            <span>Cargando los incidentes…</span>
          </p>
        ) : null}
        {carga.estado === 'fallo' ? <FalloDeConexion tipo={carga.causa} onReintentar={recargar} /> : null}
        {carga.estado === 'sin-permiso' ? (
          <Mensaje tipo="error" titulo="No tienes permiso">
            Tu cuenta no puede consultar esta sección.
          </Mensaje>
        ) : null}
        {carga.estado === 'invalido' ? (
          <Mensaje tipo="aviso" titulo="Revisa el periodo">
            El periodo puede abarcar como máximo 366 días.
          </Mensaje>
        ) : null}
        {carga.estado === 'listo' && carga.elementos.length === 0 ? <p className="empty">No hay incidentes con estos filtros en el periodo.</p> : null}
        {carga.estado === 'listo' && carga.elementos.length > 0 ? (
          <>
            <div className="tabla-tarjetas">
              <table>
                <caption className="solo-lectores">Incidentes del área piloto, del más reciente al más antiguo</caption>
                <thead className="solo-lectores">
                  <tr>
                    <th scope="col">Incidente</th>
                    <th scope="col">Distrito</th>
                    <th scope="col">Sedes</th>
                    <th scope="col">Estado</th>
                    <th scope="col">Registro</th>
                  </tr>
                </thead>
                <tbody>
                  {carga.elementos.map((f) => (
                    <FilaIncidente
                      key={f.id}
                      fila={f}
                      onRestituir={() => setDialogo({ tipo: 'restituir', fila: f })}
                      onRetirar={(sede) => setDialogo({ tipo: 'retirar', fila: f, sede })}
                    />
                  ))}
                </tbody>
              </table>
            </div>
            {falloMas ? (
              <Mensaje
                tipo="error"
                titulo="No pudimos cargar más incidentes"
                accion={
                  <Boton variante="secundario" onClick={() => void cargarMas()} cargando={cargandoMas}>
                    Reintentar
                  </Boton>
                }
              >
                Revisa tu conexión e inténtalo de nuevo.
              </Mensaje>
            ) : null}
            {carga.siguiente && !falloMas ? (
              <div className="cargar-mas">
                <Boton variante="secundario" onClick={() => void cargarMas()} cargando={cargandoMas}>
                  Cargar más
                </Boton>
              </div>
            ) : null}
          </>
        ) : null}
      </section>

      {dialogo?.tipo === 'restituir' ? (
        <DialogoRestitucion fila={dialogo.fila} onConfirmar={(sedeId, motivo) => restituir(dialogo.fila, sedeId, motivo)} onCancelar={() => setDialogo(null)} />
      ) : null}
      {dialogo?.tipo === 'retirar' ? (
        <DialogoMotivo
          titulo={`Retirar la restitución de ${dialogo.fila.referencia}`}
          descripcion={`El caso vuelve a quedar archivado para ${nombreSede(dialogo.sede)} y sale de su panel.`}
          accion="Retirar restitución"
          onConfirmar={(motivo) => retirar(dialogo.fila, dialogo.sede, motivo)}
          onCancelar={() => setDialogo(null)}
        />
      ) : null}
    </div>
  );
}

function FilaIncidente({
  fila: f,
  onRestituir,
  onRetirar,
}: {
  fila: FilaIncidenteAdministrador;
  onRestituir: () => void;
  onRetirar: (sede: Sedes[number]) => void;
}) {
  return (
    <tr className="fila-tarjeta">
      <td className="fila-tarjeta__incidente">
        <IconoCategoria categoriaId={f.categoria.id} prioridad={f.prioridad} />
        <span className="fila-tarjeta__titulo">
          <strong>{f.categoria.nombre ?? 'Categoría no disponible'}</strong>
          <small> {f.referencia}</small>
        </span>
        <ul className="incident-indicators" aria-label="Indicadores">
          <li className={`priority-badge ${PRIORIDAD[f.prioridad].clase}`}>
            <Icono nombre={PRIORIDAD[f.prioridad].icono} />
            <span>
              Prioridad: {PRIORIDAD[f.prioridad].texto}
              {f.prioridadOrigen === 'propuesta' ? ' (propuesta)' : f.prioridadOrigen === 'revisada' ? ' (revisada)' : ''}
            </span>
          </li>
          {f.vinculado ? (
            <li className="pill">
              <Icono nombre="info" />
              <span>Duplicado vinculado</span>
            </li>
          ) : null}
          {f.archivado ? (
            <li className="pill warn">
              <Icono nombre="candado" />
              <span>Archivado</span>
            </li>
          ) : null}
        </ul>
      </td>
      <td>
        <Rotulo icono="ubicacion" texto="Distrito" />
        <strong>{f.distrito ? (f.distrito.nombre ?? f.distrito.id) : 'Sin distrito resuelto'}</strong>
      </td>
      <td>
        <Rotulo icono="edificio" texto="Sedes" />
        {f.sedes.length === 0 ? (
          'Sin sede'
        ) : (
          <ul className="lista-sedes" aria-label={`Sedes de ${f.referencia}`}>
            {f.sedes.map((s) => (
              <li key={s.id}>
                {nombreSede(s)} <small>· {PAPEL[s.papel]}</small>
                {s.archivado ? <small> · Archivado</small> : null}
                {s.restituidoHasta ? (
                  <>
                    <small>
                      {' '}
                      · Restituido en {nombreSede(s)} hasta {fecha(s.restituidoHasta)}
                    </small>{' '}
                    <Boton variante="secundario" onClick={() => onRetirar(s)} aria-label={`Retirar la restitución de ${f.referencia} en ${nombreSede(s)}`}>
                      Retirar
                    </Boton>
                  </>
                ) : null}
              </li>
            ))}
          </ul>
        )}
        {f.sedes.some((s) => s.archivado) ? (
          <Boton variante="secundario" onClick={onRestituir} aria-label={`Restituir ${f.referencia} al panel`}>
            Restituir al panel
          </Boton>
        ) : null}
      </td>
      <td>
        <Rotulo icono="portapapeles" texto="Estado" />
        <EstadoChip estado={f.estado} resultado={f.resultado} />
        {f.cerradoEn ? <small className="fila-tarjeta__nota">Cierre: {fecha(f.cerradoEn)}</small> : null}
      </td>
      <td>
        <Rotulo icono="calendario" texto="Registro" />
        <strong>{fecha(f.registradoEn)}</strong>
      </td>
    </tr>
  );
}

/** Restitucion: sede participante archivada y motivo; una sola solicitud. */
function DialogoRestitucion({
  fila,
  onConfirmar,
  onCancelar,
}: {
  fila: FilaIncidenteAdministrador;
  onConfirmar: (sedeId: string, motivo: string) => Promise<string | null>;
  onCancelar: () => void;
}) {
  const idTitulo = useId();
  const archivadas = fila.sedes.filter((s) => s.archivado);
  const [sedeId, setSedeId] = useState(archivadas.length === 1 ? archivadas[0]!.id : '');
  const [motivo, setMotivo] = useState('');
  const [errores, setErrores] = useState<{ sede?: string; motivo?: string }>({});
  const [fallo, setFallo] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  async function enviar(e: FormEvent) {
    e.preventDefault();
    if (enviando) return;
    const err = { sede: sedeId ? undefined : 'Elige la sede.', motivo: motivoInvalido(motivo) ?? undefined };
    setErrores(err);
    if (err.sede || err.motivo) return;
    setEnviando(true);
    setFallo(null);
    const r = await onConfirmar(sedeId, motivo.trim());
    setEnviando(false);
    if (r) setFallo(r);
  }

  return (
    <Dialogo tituloId={idTitulo} ocupado={enviando} onCerrar={onCancelar}>
      <form className="form-grid compact" onSubmit={(e) => void enviar(e)} aria-labelledby={idTitulo} noValidate>
        <h3 id={idTitulo} className="form-grid__completo">
          Restituir {fila.referencia} al panel
        </h3>
        <p className="campo__ayuda form-grid__completo">
          El caso vuelve al panel de la sede durante 30 días para consultarlo. No se reabre ni cambia su estado, y tú no obtienes permisos de
          atención.
        </p>
        {fallo ? (
          <div className="form-grid__completo">
            <Mensaje tipo="error" titulo="No se aplicó el cambio">
              {fallo}
            </Mensaje>
          </div>
        ) : null}
        <div className="form-grid__completo">
          <CampoSeleccion etiqueta="Sede" value={sedeId} onChange={(e) => setSedeId(e.target.value)} error={errores.sede}>
            <option value="">Elige…</option>
            {archivadas.map((s) => (
              <option key={s.id} value={s.id}>
                {nombreSede(s)} ({PAPEL[s.papel]})
              </option>
            ))}
          </CampoSeleccion>
        </div>
        <div className="form-grid__completo">
          <CampoTextoLargo
            etiqueta="Motivo"
            ayuda={`Entre ${MOTIVO_MIN} y ${MOTIVO_MAX} caracteres. Queda registrado en el historial del incidente.`}
            value={motivo}
            maxLength={MOTIVO_MAX}
            rows={3}
            onChange={(e) => setMotivo(e.target.value)}
            error={errores.motivo}
            required
          />
        </div>
        <div className="acciones-tarjeta form-grid__completo">
          <Boton type="submit" cargando={enviando}>
            Restituir
          </Boton>
          <Boton variante="secundario" onClick={onCancelar} disabled={enviando}>
            Cancelar
          </Boton>
        </div>
      </form>
    </Dialogo>
  );
}
