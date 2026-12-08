import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import {
  api,
  type ArchivoDescargado,
  type FiltroInformes,
  type InformeSede,
  type Resultado,
  type Rol,
  type Sede,
  type TipoInstitucion,
} from '../../api/cliente';
import { Boton } from '../../componentes/Boton';
import { CampoSeleccion } from '../../componentes/Campo';
import { Dialogo } from '../../componentes/Dialogo';
import { FalloDeConexion } from '../../componentes/FalloDeConexion';
import { Icono } from '../../componentes/iconos';
import { Mensaje } from '../../componentes/Mensaje';
import { TarjetaIndicador } from '../../componentes/TarjetaIndicador';
import { useSesion } from '../../sesion/SesionContexto';
import { fechaHora } from '../administracion/comun';
import { INSTITUCION } from '../incidentes/etiquetas';

/**
 * Informes de sede (cambio panel-admin-reportes-periodo, spec `web/informes-panel`). El operador lista y
 * descarga los informes mensuales de su sede y genera el quincenal a demanda (no se archiva). El administrador
 * lista los de todas las sedes con filtros y confirma, antes de su primera descarga de la sesion, que el PDF
 * contiene datos personales y que la descarga queda registrada. Solo clases y componentes existentes.
 */

const DESFASE_LIMA_MS = 5 * 60 * 60 * 1000;
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

/** Mes AAAA-MM en hora de Lima, `atras` meses antes del actual. */
export function mesLima(ahora: Date, atras = 0): string {
  const d = new Date(ahora.getTime() - DESFASE_LIMA_MS);
  const total = d.getUTCFullYear() * 12 + d.getUTCMonth() - atras;
  return `${Math.floor(total / 12)}-${String((total % 12) + 1).padStart(2, '0')}`;
}

/** «noviembre de 2026» a partir de AAAA-MM o AAAA-MM-DD. */
export function nombreMes(mes: string): string {
  const [a, m] = mes.split('-');
  return `${MESES[Number(m) - 1]} de ${a}`;
}

/** « · parte 2 de 3» si el informe del mes se guardó en varias partes (más de 2 000 incidentes). */
/** «2026-11» → «nov. 2026»: la forma corta cabe en la cifra de una tarjeta. */
function mesCorto(mes: string): string {
  const [a, m] = mes.split('-');
  const nombre = MESES[Number(m) - 1];
  return nombre && a ? `${nombre.slice(0, 3)}. ${a}` : mes;
}

function deParte(i: Pick<InformeSede, 'parte' | 'partes'>): string {
  return i.partes > 1 ? ` · parte ${i.parte} de ${i.partes}` : '';
}

function tamano(bytes: number): string {
  return bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / (1024 * 1024)).toFixed(1).replace('.', ',')} MB`;
}

/** Entrega el PDF al navegador sin guardarlo en almacenamiento local; la URL de objeto se revoca enseguida. */
export function guardarArchivo(a: ArchivoDescargado): void {
  const url = URL.createObjectURL(a.blob);
  const enlace = document.createElement('a');
  enlace.href = url;
  enlace.download = a.nombre;
  enlace.rel = 'noopener';
  document.body.append(enlace);
  enlace.click();
  enlace.remove();
  setTimeout(() => URL.revokeObjectURL(url), 0);
}

/** Administradores que ya confirmaron la advertencia en esta visita (solo memoria; un recargo vuelve a pedirla). */
const advertidos = new Set<string>();
export function olvidarAdvertenciaInformes(): void {
  advertidos.clear();
}

type Carga =
  | { readonly estado: 'cargando' }
  | { readonly estado: 'listo'; readonly elementos: readonly InformeSede[] }
  | { readonly estado: 'sin-permiso'; readonly sinSede: boolean }
  | { readonly estado: 'invalido' }
  | { readonly estado: 'fallo'; readonly causa: 'red' | 'servicio' };

type Fallido = Exclude<Resultado<unknown>, { tipo: 'ok' }>;

function textoFalloDescarga(r: Fallido): string {
  if (r.tipo === 'red') return 'No hay conexión con el servicio. No se descargó ningún archivo.';
  if (r.tipo === 'servicio') return 'El servicio no respondió. No se descargó ningún archivo.';
  if (r.estado === 404) return 'El informe ya no está disponible. Actualiza la lista.';
  if (r.estado === 403) return 'Tu cuenta no puede descargar este informe.';
  return 'No se pudo preparar el archivo.';
}

export function InformesPanel({ rol }: { rol: Rol }) {
  const { sesion, expirar } = useSesion();
  const usuarioId = sesion.estado === 'autenticado' ? sesion.usuario.id : '';
  const idLista = useId();
  const [filtro, setFiltro] = useState<FiltroInformes>({});
  const [carga, setCarga] = useState<Carga>({ estado: 'cargando' });
  const [intento, setIntento] = useState(0);
  const [descargando, setDescargando] = useState<string | null>(null);
  const [falloDescarga, setFalloDescarga] = useState<{
    readonly informe: InformeSede;
    readonly texto: string;
  } | null>(null);
  const [advertir, setAdvertir] = useState<InformeSede | null>(null);
  const origenAdvertencia = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const control = new AbortController();
    api
      .informes(filtro, control.signal)
      .then((r) => {
        if (r.tipo === 'ok') setCarga({ estado: 'listo', elementos: r.datos.elementos });
        else if (r.tipo === 'error' && r.estado === 401) expirar();
        else if (r.tipo === 'error' && r.estado === 403)
          setCarga({
            estado: 'sin-permiso',
            sinSede: r.codigo === 'SIN_AMBITO',
          });
        else if (r.tipo === 'error' && r.estado === 422) setCarga({ estado: 'invalido' });
        else
          setCarga({
            estado: 'fallo',
            causa: r.tipo === 'red' ? 'red' : 'servicio',
          });
      })
      .catch(() => {
        /* cancelada al salir */
      });
    return () => control.abort();
  }, [filtro, intento, expirar]);

  const recargar = () => {
    setCarga({ estado: 'cargando' });
    setIntento((n) => n + 1);
  };

  async function descargar(i: InformeSede) {
    if (descargando) return;
    setDescargando(i.id);
    setFalloDescarga(null);
    const r = await api.descargarInforme(i.id);
    setDescargando(null);
    if (r.tipo === 'ok') return guardarArchivo(r.datos);
    if (r.tipo === 'error' && r.estado === 401) return expirar();
    setFalloDescarga({ informe: i, texto: textoFalloDescarga(r) });
  }

  function pedirDescarga(i: InformeSede) {
    if (rol === 'administrador' && !advertidos.has(usuarioId)) {
      origenAdvertencia.current = document.activeElement as HTMLElement | null;
      return setAdvertir(i);
    }
    void descargar(i);
  }

  function confirmarAdvertencia() {
    const i = advertir;
    advertidos.add(usuarioId);
    setAdvertir(null);
    origenAdvertencia.current?.focus();
    if (i) void descargar(i);
  }

  return (
    <div className="page-stack">
      {rol === 'operador' ? <InformeQuincenal onSesionVencida={expirar} /> : null}
      {carga.estado === 'listo' ? <ResumenInformes elementos={carga.elementos} rol={rol} /> : null}
      <section className="panel" aria-labelledby={idLista}>
        <div className="panel-heading">
          <div>
            <span className="eyebrow">Archivo</span>
            <h2 id={idLista} className="titulo-con-icono">
              <span className="titulo-con-icono__icono" aria-hidden="true">
                <Icono nombre="documento" />
              </span>
              Informes mensuales
            </h2>
          </div>
          <Boton variante="secundario" onClick={recargar} cargando={carga.estado === 'cargando'}>
            <Icono nombre="actualizar" />
            Actualizar
          </Boton>
        </div>
        <p className="campo__ayuda">
          {rol === 'operador'
            ? 'Al terminar cada mes se genera el informe de tu sede y se conserva 12 meses. Los incidentes cerrados de meses anteriores ya no están en el panel: se consultan en estos informes.'
            : 'Informes mensuales de todas las sedes, conservados 12 meses. Contienen datos personales: cada descarga queda registrada en el historial.'}
        </p>
        {rol === 'administrador' ? (
          <FiltrosInformes
            filtro={filtro}
            onCambiar={(f) => {
              setCarga({ estado: 'cargando' });
              setFiltro(f);
            }}
          />
        ) : null}

        {falloDescarga ? (
          <Mensaje
            tipo="error"
            titulo="No se descargó el informe"
            accion={
              <Boton variante="secundario" onClick={() => void descargar(falloDescarga.informe)} cargando={descargando === falloDescarga.informe.id}>
                Reintentar
              </Boton>
            }
          >
            {falloDescarga.texto}
          </Mensaje>
        ) : null}

        {carga.estado === 'cargando' ? (
          <p role="status" className="pendiente">
            <Icono nombre="reloj" />
            <span>Cargando los informes…</span>
          </p>
        ) : null}
        {carga.estado === 'fallo' ? <FalloDeConexion tipo={carga.causa} onReintentar={recargar} /> : null}
        {carga.estado === 'sin-permiso' ? (
          <Mensaje tipo="error" titulo="No puedes consultar los informes">
            {carga.sinSede ? 'Tu cuenta no tiene una sede asignada.' : 'Tu cuenta no puede consultar esta sección.'}
          </Mensaje>
        ) : null}
        {carga.estado === 'invalido' ? (
          <Mensaje tipo="aviso" titulo="Revisa el periodo">
            El mes inicial debe ser anterior o igual al mes final.
          </Mensaje>
        ) : null}
        {carga.estado === 'listo' && carga.elementos.length === 0 ? (
          <p className="empty">
            {rol === 'operador' ? 'Tu sede aún no tiene informes mensuales archivados.' : 'No hay informes archivados con estos filtros.'}
          </p>
        ) : null}
        {carga.estado === 'listo' && carga.elementos.length > 0 ? (
          <>
            <p className="fila-tarjeta__cuenta">{carga.elementos.length === 1 ? '1 informe' : `${carga.elementos.length} informes`}</p>
            <div className="table-wrap tabla-informes" role="region" aria-label="Tabla de informes mensuales" tabIndex={0}>
              <table>
                <caption className="solo-lectores">Informes mensuales, del más reciente al más antiguo</caption>
                <thead>
                  <tr>
                    <th scope="col">Periodo</th>
                    {rol === 'administrador' ? <th scope="col">Sede</th> : null}
                    <th scope="col">Tamaño</th>
                    <th scope="col">Casos</th>
                    <th scope="col">Generado</th>
                    <th scope="col">
                      <span className="solo-lectores">Acción</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {carga.elementos.map((i) => (
                    <tr key={i.id}>
                      <td>
                        <span className="informe-periodo">
                          <span className="informe-periodo__icono" aria-hidden="true">
                            <Icono nombre="documento" />
                          </span>
                          <span>
                            <strong>{nombreMes(i.periodo)}</strong>
                            {i.partes > 1 ? (
                              <small>
                                {' '}
                                · parte {i.parte} de {i.partes}
                              </small>
                            ) : null}
                          </span>
                        </span>
                      </td>
                      {rol === 'administrador' ? (
                        <td>
                          {i.sede.nombre ?? 'Sede no disponible'}
                          {i.sede.institucion ? <small> · {INSTITUCION[i.sede.institucion as TipoInstitucion] ?? i.sede.institucion}</small> : null}
                        </td>
                      ) : null}
                      <td>{tamano(i.tamano)}</td>
                      <td>
                        <span className={i.incidentes > 0 ? 'estado-chip estado-chip--exito' : 'estado-chip estado-chip--neutro'}>{i.incidentes}</span>
                      </td>
                      <td>{fechaHora(i.generadoEn)}</td>
                      <td>
                        <Boton
                          variante="secundario"
                          onClick={() => pedirDescarga(i)}
                          cargando={descargando === i.id}
                          aria-label={`Descargar el informe de ${nombreMes(i.periodo)}${deParte(i).replace(' · ', ', ')}${rol === 'administrador' && i.sede.nombre ? ` de ${i.sede.nombre}` : ''}`}
                        >
                          <Icono nombre="descarga" />
                          Descargar
                        </Boton>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        ) : null}
      </section>
      {advertir ? (
        <AdvertenciaDescarga
          onConfirmar={confirmarAdvertencia}
          onCancelar={() => {
            setAdvertir(null);
            origenAdvertencia.current?.focus();
          }}
        />
      ) : null}
    </div>
  );
}

/**
 * Cifras de los informes listados (DESIGN.md «Informes en tarjetas»): se cuentan sobre la lista cargada con los
 * filtros vigentes. El operador solo ve su sede, por eso no lleva la cifra de sedes.
 */
function ResumenInformes({ elementos, rol }: { elementos: readonly InformeSede[]; rol: Rol }) {
  const sedes = new Set(elementos.map((i) => i.sede.id)).size;
  const casos = elementos.reduce((n, i) => n + i.incidentes, 0);
  const ultimo = elementos.reduce<string | null>((max, i) => (max === null || i.periodo > max ? i.periodo : max), null);
  const cifra = (n: number) => n.toLocaleString('es-PE');
  return (
    <div className="kpi-grid" role="group" aria-label="Resumen de los informes listados">
      <TarjetaIndicador compacta icono="documento" etiqueta="Informes listados" valor={cifra(elementos.length)} nota="Con los filtros elegidos" />
      {rol === 'administrador' ? (
        <TarjetaIndicador compacta icono="capas" etiqueta="Sedes con informes" valor={cifra(sedes)} nota="Entre los informes listados" />
      ) : null}
      <TarjetaIndicador compacta icono="tendencia" etiqueta="Casos en los informes" valor={cifra(casos)} nota="Suma de los casos detallados" />
      <TarjetaIndicador
        compacta
        icono="calendario"
        etiqueta="Último periodo"
        valor={ultimo ? mesCorto(ultimo) : 'Sin informes'}
        nota="Mes más reciente listado"
      />
    </div>
  );
}

function AdvertenciaDescarga({ onConfirmar, onCancelar }: { onConfirmar: () => void; onCancelar: () => void }) {
  const idTitulo = useId();
  const idTexto = useId();
  return (
    <Dialogo tituloId={idTitulo} descripcionId={idTexto} ocupado={false} onCerrar={onCancelar} rol="alertdialog">
      <div className="form-grid compact">
        <h3 id={idTitulo} className="form-grid__completo">
          El informe contiene datos personales
        </h3>
        <p id={idTexto} className="form-grid__completo">
          Incluye el contacto de quien reportó, el punto exacto y los motivos de la sede. La descarga queda registrada con tu cuenta. Una copia descargada ya no
          se elimina con la conservación: no la difundas.
        </p>
        <div className="acciones-tarjeta form-grid__completo">
          <Boton onClick={onConfirmar}>Entiendo, descargar</Boton>
          <Boton variante="secundario" onClick={onCancelar}>
            Cancelar
          </Boton>
        </div>
      </div>
    </Dialogo>
  );
}

function FiltrosInformes({ filtro, onCambiar }: { filtro: FiltroInformes; onCambiar: (f: FiltroInformes) => void }) {
  const [sedes, setSedes] = useState<readonly Sede[]>([]);
  const [institucion, setInstitucion] = useState<TipoInstitucion | ''>('');
  useEffect(() => {
    const control = new AbortController();
    api
      .sedes(control.signal)
      .then((r) => {
        if (r.tipo === 'ok') setSedes(r.datos.sedes);
      })
      .catch(() => {
        /* cancelada */
      });
    return () => control.abort();
  }, []);
  const ahora = new Date();
  const meses = Array.from({ length: 13 }, (_, k) => mesLima(ahora, k));
  const visibles = institucion ? sedes.filter((s) => s.institucionId === institucion) : sedes;

  return (
    <form className="form-grid compact filtros-rejilla" aria-label="Filtrar informes" onSubmit={(e: FormEvent) => e.preventDefault()}>
      <CampoSeleccion etiqueta="Desde" value={filtro.desde ?? ''} onChange={(e) => onCambiar({ ...filtro, desde: e.target.value || undefined })}>
        <option value="">Todos los meses</option>
        {meses.map((m) => (
          <option key={m} value={m}>
            {nombreMes(m)}
          </option>
        ))}
      </CampoSeleccion>
      <CampoSeleccion etiqueta="Hasta" value={filtro.hasta ?? ''} onChange={(e) => onCambiar({ ...filtro, hasta: e.target.value || undefined })}>
        <option value="">Todos los meses</option>
        {meses.map((m) => (
          <option key={m} value={m}>
            {nombreMes(m)}
          </option>
        ))}
      </CampoSeleccion>
      <CampoSeleccion
        etiqueta="Institución"
        value={institucion}
        onChange={(e) => {
          const v = e.target.value as TipoInstitucion | '';
          setInstitucion(v);
          // La sede elegida deja de valer si es de otra institucion.
          const sede = sedes.find((s) => s.id === filtro.sedeId);
          if (sede && v && sede.institucionId !== v) onCambiar({ ...filtro, sedeId: undefined });
        }}
      >
        <option value="">Todas</option>
        {(Object.keys(INSTITUCION) as TipoInstitucion[]).map((i) => (
          <option key={i} value={i}>
            {INSTITUCION[i]}
          </option>
        ))}
      </CampoSeleccion>
      <CampoSeleccion etiqueta="Sede" value={filtro.sedeId ?? ''} onChange={(e) => onCambiar({ ...filtro, sedeId: e.target.value || undefined })}>
        <option value="">Todas</option>
        {visibles.map((s) => (
          <option key={s.id} value={s.id}>
            {s.nombre}
          </option>
        ))}
      </CampoSeleccion>
    </form>
  );
}

/** Quincenal a demanda del operador: se descarga y no se agrega a la lista de archivados. */
function InformeQuincenal({ onSesionVencida }: { onSesionVencida: () => void }) {
  const id = useId();
  const ahora = new Date();
  const meses = [mesLima(ahora), mesLima(ahora, 1)];
  const diaLima = new Date(ahora.getTime() - DESFASE_LIMA_MS).getUTCDate();
  const [mes, setMes] = useState(meses[0]!);
  const [quincena, setQuincena] = useState<1 | 2>(diaLima > 15 ? 2 : 1);
  const [enviando, setEnviando] = useState(false);
  const [resultado, setResultado] = useState<{
    readonly tipo: 'exito' | 'error';
    readonly titulo: string;
    readonly texto: string;
  } | null>(null);

  // En el mes en curso, la segunda quincena solo existe desde el dia 16.
  const futura = mes === meses[0] && quincena === 2 && diaLima <= 15;
  const parcial = mes === meses[0] && (quincena === 1 ? diaLima <= 15 : true);

  async function generar() {
    if (enviando || futura) return;
    setEnviando(true);
    setResultado(null);
    const r = await api.informeQuincenal(mes, quincena);
    if (r.tipo === 'ok') {
      guardarArchivo(r.datos);
      // Más de 2 000 incidentes: el informe viene en partes y se descargan las demás una tras otra.
      const partes = r.datos.partes;
      for (let parte = 2; parte <= partes; parte++) {
        const siguiente = await api.informeQuincenal(mes, quincena, parte);
        if (siguiente.tipo !== 'ok') {
          setEnviando(false);
          if (siguiente.tipo === 'error' && siguiente.estado === 401) return onSesionVencida();
          return setResultado({
            tipo: 'error',
            titulo: 'El informe quedó incompleto',
            texto: `Se descargaron ${parte - 1} de ${partes} partes. ${textoFalloDescarga(siguiente)} Vuelve a generarlo para obtener todas las partes.`,
          });
        }
        guardarArchivo(siguiente.datos);
      }
      setEnviando(false);
      const enPartes = partes > 1 ? ` Tiene más de 2 000 incidentes: se descargó en ${partes} partes.` : '';
      return setResultado({
        tipo: 'exito',
        titulo: parcial ? 'Informe parcial descargado' : 'Informe descargado',
        texto: parcial
          ? `La quincena aún no termina: el informe incluye solo los cierres hasta ahora. No se archiva ni aparece en la lista.${enPartes}`
          : `El informe quincenal no se archiva ni aparece en la lista de informes mensuales.${enPartes}`,
      });
    }
    setEnviando(false);
    if (r.tipo === 'error' && r.estado === 401) return onSesionVencida();
    if (r.tipo === 'error' && r.estado === 422)
      return setResultado({
        tipo: 'error',
        titulo: 'No se generó el informe',
        texto: 'Esa quincena todavía no empieza. Elige una quincena en curso o terminada.',
      });
    if (r.tipo === 'error' && r.estado === 403)
      return setResultado({
        tipo: 'error',
        titulo: 'No se generó el informe',
        texto: 'Tu cuenta no puede generar el informe de esta sede.',
      });
    setResultado({
      tipo: 'error',
      titulo: 'No se generó el informe',
      texto: textoFalloDescarga(r),
    });
  }

  return (
    <section className="panel" aria-labelledby={id}>
      <div className="panel-heading">
        <div>
          <span className="eyebrow">A demanda</span>
          <h2 id={id}>Informe quincenal</h2>
        </div>
      </div>
      <p className="campo__ayuda">
        Genera un PDF de una quincena con el mismo contenido que el informe mensual. No se archiva: descárgalo cuando lo necesites.
      </p>
      {resultado ? (
        <div role={resultado.tipo === 'exito' ? 'status' : undefined}>
          <Mensaje
            tipo={resultado.tipo}
            titulo={resultado.titulo}
            accion={
              resultado.tipo === 'error' ? (
                <Boton variante="secundario" onClick={() => void generar()} cargando={enviando}>
                  Reintentar
                </Boton>
              ) : undefined
            }
          >
            {resultado.texto}
          </Mensaje>
        </div>
      ) : null}
      <form
        className="form-grid compact"
        onSubmit={(e) => {
          e.preventDefault();
          void generar();
        }}
        aria-label="Generar informe quincenal"
        noValidate
      >
        <CampoSeleccion etiqueta="Mes" value={mes} onChange={(e) => setMes(e.target.value)}>
          {meses.map((m) => (
            <option key={m} value={m}>
              {nombreMes(m)}
            </option>
          ))}
        </CampoSeleccion>
        <CampoSeleccion
          etiqueta="Quincena"
          value={String(quincena)}
          onChange={(e) => setQuincena(e.target.value === '2' ? 2 : 1)}
          error={futura ? 'La segunda quincena empieza el día 16.' : undefined}
        >
          <option value="1">Primera (días 1 al 15)</option>
          <option value="2">Segunda (del 16 a fin de mes)</option>
        </CampoSeleccion>
        <div className="form-grid__acciones">
          <Boton type="submit" cargando={enviando} disabled={futura}>
            {enviando ? 'Generando…' : 'Generar informe quincenal'}
          </Boton>
        </div>
      </form>
    </section>
  );
}
