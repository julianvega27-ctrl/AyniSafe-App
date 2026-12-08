import { useEffect, useId, useState, type ReactNode } from 'react';
import {
  api,
  type CategoriaCatalogo,
  type CeldaIndicador,
  type DistritoCatalogo,
  type FiltroIndicadores,
  type GrupoIndicador,
  type IndicadoresPanel as Datos,
  type PeriodoIndicadores,
  type Prioridad,
  type Rol,
  type Sede,
  type TipoInstitucion,
} from '../../api/cliente';
import { Boton } from '../../componentes/Boton';
import { CampoSeleccion } from '../../componentes/Campo';
import { FalloDeConexion } from '../../componentes/FalloDeConexion';
import { GraficoBarras, GraficoSerie, MENOS_DE_5 } from '../../componentes/Grafico';
import { Icono } from '../../componentes/iconos';
import { Mensaje } from '../../componentes/Mensaje';
import { SelectorPeriodo } from '../../componentes/SelectorPeriodo';
import { TarjetaIndicador } from '../../componentes/TarjetaIndicador';
import { fecha, INSTITUCION, PRIORIDAD } from '../incidentes/etiquetas';
import { guardarArchivo } from '../informes/InformesPanel';

export { MENOS_DE_5 };

const PERIODOS: readonly (readonly [string, string])[] = [
  ['7', 'Últimos 7 días'],
  ['30', 'Últimos 30 días'],
  ['90', 'Últimos 90 días'],
  ['rango', 'Rango de fechas'],
];

/** Estado y resultado en un solo selector, como en la lista del administrador; un resultado implica el cierre. */
const SITUACION: Readonly<Record<string, { readonly texto: string; readonly filtro: Pick<FiltroIndicadores, 'estado' | 'resultado'> }>> = {
  REGISTRADO: { texto: 'Registrado', filtro: { estado: 'REGISTRADO' } },
  EN_REVISION: { texto: 'En revisión', filtro: { estado: 'EN_REVISION' } },
  EN_ATENCION: { texto: 'En atención', filtro: { estado: 'EN_ATENCION' } },
  CERRADO: { texto: 'Cerrado', filtro: { estado: 'CERRADO' } },
  ATENDIDO: { texto: 'Cerrado – Atendido', filtro: { resultado: 'ATENDIDO' } },
  DESCARTADO: { texto: 'Cerrado – Descartado', filtro: { resultado: 'DESCARTADO' } },
};

/** Variante B: color de la insignia de prioridad, siempre con su nombre escrito. */
const CLASE_PRIORIDAD: Readonly<Record<string, string>> = {
  URGENTE: 'grafico__barra--urgente',
  ALTA: 'grafico__barra--alta',
  NORMAL: 'grafico__barra--normal',
  SIN_EVALUAR: 'grafico__barra--sin-evaluar',
};

interface Filtros {
  readonly periodo: string;
  readonly desde: string;
  readonly hasta: string;
  readonly situacion: string;
  readonly prioridad: Prioridad | '';
  readonly distritoId: string;
  readonly categoriaId: string;
  readonly institucion: TipoInstitucion | '';
  readonly sedeId: string;
}
const INICIALES: Filtros = { periodo: '30', desde: '', hasta: '', situacion: '', prioridad: '', distritoId: '', categoriaId: '', institucion: '', sedeId: '' };

/** Consulta a la API; null mientras el rango de fechas esta incompleto (no se consulta). */
function consulta(f: Filtros, rol: Rol): FiltroIndicadores | null {
  const base: FiltroIndicadores = {
    ...(SITUACION[f.situacion]?.filtro ?? {}),
    prioridad: f.prioridad,
    distritoId: f.distritoId,
    categoriaId: f.categoriaId,
    ...(rol === 'administrador' ? { institucion: f.institucion, sedeId: f.sedeId } : {}),
  };
  if (f.periodo !== 'rango') return { periodo: Number(f.periodo) as PeriodoIndicadores, ...base };
  return f.desde && f.hasta ? { desde: f.desde, hasta: f.hasta, ...base } : null;
}

type Carga =
  | { readonly estado: 'esperando-rango' }
  | { readonly estado: 'cargando' }
  | { readonly estado: 'listo'; readonly datos: Datos }
  | { readonly estado: 'rango-invalido' }
  | { readonly estado: 'fallo'; readonly causa: 'red' | 'servicio' }
  | { readonly estado: 'sin-ambito' };

const texto = (c: CeldaIndicador | undefined) => (!c ? 'Sin datos' : 'oculto' in c ? MENOS_DE_5 : c.valor.toLocaleString('es-PE'));

/** Duracion legible a partir de minutos; null se declara como falta de datos. */
export function duracion(minutos: number | null | undefined): string {
  if (minutos === null || minutos === undefined) return 'Sin datos suficientes';
  if (minutos < 120) return `${minutos.toLocaleString('es-PE', { maximumFractionDigits: 1 })} min`;
  if (minutos < 48 * 60) return `${(minutos / 60).toLocaleString('es-PE', { maximumFractionDigits: 1 })} h`;
  return `${(minutos / 1440).toLocaleString('es-PE', { maximumFractionDigits: 1 })} días`;
}

/**
 * Indicadores del panel (cambio 9 ampliado por panel-admin-reportes-periodo; RF21, RF27, RF58). Cifras de
 * `GET /panel/indicadores` en el ambito del rol, con periodo o rango de hasta 366 dias y filtros. El umbral de
 * cinco lo aplica la API solo al operador. Graficos del rol visual de DESIGN.md con su tabla equivalente; el
 * administrador exporta el PDF con los filtros vigentes.
 */
export function IndicadoresPanel({ rol, onSesionVencida }: { rol: Rol; onSesionVencida?: () => void }) {
  const idFiltros = useId();
  const [filtros, setFiltros] = useState<Filtros>(INICIALES);
  const [carga, setCarga] = useState<Carga>({ estado: 'cargando' });
  const [intento, setIntento] = useState(0);
  const [catalogos, setCatalogos] = useState<{ distritos: readonly DistritoCatalogo[]; categorias: readonly CategoriaCatalogo[]; sedes: readonly Sede[] }>({
    distritos: [],
    categorias: [],
    sedes: [],
  });
  const [exportando, setExportando] = useState(false);
  const [falloExportar, setFalloExportar] = useState<string | null>(null);
  const [masFiltros, setMasFiltros] = useState(false);
  const idMasFiltros = useId();
  /** Operadores activos del resumen del administrador; null mientras carga o si falla («Sin datos»). */
  const [operadores, setOperadores] = useState<number | null>(null);
  const q = consulta(filtros, rol);

  useEffect(() => {
    if (rol !== 'administrador') return;
    const control = new AbortController();
    api
      .resumenPanel(control.signal)
      .then((r) => {
        if (r.tipo === 'ok' && r.datos.rol === 'administrador') setOperadores(r.datos.operadoresActivos);
      })
      .catch(() => undefined);
    return () => control.abort();
  }, [rol]);
  const claveConsulta = JSON.stringify(q);

  useEffect(() => {
    const control = new AbortController();
    const s = control.signal;
    void Promise.all([
      api.distritos(s),
      rol === 'administrador' ? api.categoriasAdministrador(s) : api.categorias(s),
      rol === 'administrador' ? api.sedes(s) : Promise.resolve(null),
    ])
      .then(([d, c, se]) =>
        setCatalogos({
          distritos: d.tipo === 'ok' ? d.datos.distritos : [],
          categorias: c.tipo === 'ok' ? c.datos.categorias : [],
          sedes: se && se.tipo === 'ok' ? se.datos.sedes : [],
        }),
      )
      .catch(() => undefined);
    return () => control.abort();
  }, [rol]);

  useEffect(() => {
    const filtro = JSON.parse(claveConsulta) as FiltroIndicadores | null;
    if (!filtro) {
      setCarga({ estado: 'esperando-rango' });
      return;
    }
    const control = new AbortController();
    setCarga({ estado: 'cargando' });
    api
      .indicadoresPanel(filtro, control.signal)
      .then((r) => {
        if (r.tipo === 'ok') setCarga({ estado: 'listo', datos: r.datos });
        else if (r.tipo === 'error' && r.estado === 401) onSesionVencida?.();
        else if (r.tipo === 'error' && r.estado === 403) setCarga({ estado: 'sin-ambito' });
        else if (r.tipo === 'error' && r.estado === 422) setCarga({ estado: 'rango-invalido' });
        else setCarga({ estado: 'fallo', causa: r.tipo === 'red' ? 'red' : 'servicio' });
      })
      .catch(() => undefined);
    return () => control.abort();
  }, [claveConsulta, intento, onSesionVencida]);

  const cambiar = (f: Partial<Filtros>) => {
    setFalloExportar(null);
    setFiltros((x) => ({ ...x, ...f }));
  };

  async function exportar() {
    if (!q || exportando) return;
    setExportando(true);
    setFalloExportar(null);
    const r = await api.exportarIndicadores(q);
    setExportando(false);
    if (r.tipo === 'ok') return guardarArchivo(r.datos);
    if (r.tipo === 'error' && r.estado === 401) return onSesionVencida?.();
    setFalloExportar(
      r.tipo === 'red'
        ? 'No hay conexión con el servicio. No se descargó ningún archivo.'
        : r.tipo === 'error' && r.estado === 422
          ? 'Revisa el periodo: el rango puede abarcar como máximo 366 días.'
          : 'El servicio no pudo preparar el PDF. No se descargó ningún archivo.',
    );
  }

  const ambito = rol === 'operador' ? 'los incidentes en que participa tu sede dentro de su ámbito' : 'los incidentes de toda el área piloto';
  const sedesVisibles = filtros.institucion ? catalogos.sedes.filter((s) => s.institucionId === filtros.institucion) : catalogos.sedes;
  // Filtros de «Más filtros»: cuantos estan activos se dice en el boton aunque el bloque este cerrado.
  const secundarios = [filtros.situacion, filtros.prioridad, ...(rol === 'administrador' ? [filtros.institucion, filtros.sedeId] : [])].filter(Boolean).length;

  let contenido: ReactNode = null;
  if (carga.estado === 'cargando') {
    contenido = (
      <p role="status" className="pendiente">
        <Icono nombre="reloj" />
        <span>Calculando los indicadores…</span>
      </p>
    );
  } else if (carga.estado === 'fallo') {
    contenido = <FalloDeConexion tipo={carga.causa} onReintentar={() => setIntento((n) => n + 1)} />;
  } else if (carga.estado === 'sin-ambito') {
    contenido = <p className="empty">Tu cuenta no tiene una sede habilitada; no hay indicadores que mostrar.</p>;
  } else if (carga.estado === 'listo') {
    contenido = <Contenido d={carga.datos} rol={rol} onActualizar={() => setIntento((n) => n + 1)} />;
  }

  return (
    <div className="page-stack">
      {carga.estado === 'listo' ? <Tarjetas d={carga.datos} rol={rol} operadores={operadores} /> : null}
      <section className="panel" aria-labelledby={idFiltros}>
        <div className="panel-heading">
          <h2 id={idFiltros} className="titulo-con-icono">
            <span className="titulo-con-icono__icono" aria-hidden="true">
              <Icono nombre="filtro" />
            </span>
            Análisis de incidentes
          </h2>
          {rol === 'administrador' ? (
            <Boton variante="secundario" onClick={() => void exportar()} cargando={exportando} disabled={!q}>
              <Icono nombre="documento" />
              {exportando ? 'Preparando el PDF…' : 'Exportar PDF'}
            </Boton>
          ) : null}
        </div>
        <div className="filtros-rejilla filtros-rejilla--analisis">
          <CampoSeleccion etiqueta="Periodo" value={filtros.periodo} onChange={(e) => cambiar({ periodo: e.target.value })}>
            {PERIODOS.map(([v, t]) => (
              <option key={v} value={v}>
                {t}
              </option>
            ))}
          </CampoSeleccion>
          {filtros.periodo === 'rango' ? (
            <SelectorPeriodo
              etiqueta="Fechas"
              desde={filtros.desde}
              hasta={filtros.hasta}
              maxDias={366}
              vacio="Elegir fechas"
              onChange={(desde, hasta) => cambiar({ desde, hasta })}
              error={carga.estado === 'rango-invalido' ? 'El rango debe tener entre 1 y 366 días.' : undefined}
            />
          ) : null}
          <CampoSeleccion etiqueta="Distrito" value={filtros.distritoId} onChange={(e) => cambiar({ distritoId: e.target.value })}>
            <option value="">Todos</option>
            {catalogos.distritos.map((d) => (
              <option key={d.id} value={d.id}>
                {d.nombre}
              </option>
            ))}
          </CampoSeleccion>
          <CampoSeleccion etiqueta="Categoría" value={filtros.categoriaId} onChange={(e) => cambiar({ categoriaId: e.target.value })}>
            <option value="">Todas</option>
            {catalogos.categorias.map((c) => (
              <option key={c.id} value={c.id}>
                {c.nombre}
              </option>
            ))}
          </CampoSeleccion>
          <div className="filtros-analisis__acciones">
            <Boton variante="secundario" aria-expanded={masFiltros} aria-controls={idMasFiltros} onClick={() => setMasFiltros((v) => !v)}>
              <Icono nombre="filtro" />
              {masFiltros ? 'Menos filtros' : 'Más filtros'}
              {secundarios ? <span className="filtros-analisis__cuenta"> ({secundarios} activos)</span> : null}
            </Boton>
            <Boton variante="enlace" onClick={() => cambiar(INICIALES)}>
              Limpiar
            </Boton>
          </div>
        </div>
        <div id={idMasFiltros} className="filtros-rejilla filtros-analisis__mas" hidden={!masFiltros}>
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
          {rol === 'administrador' ? (
            <>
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
              <CampoSeleccion etiqueta="Sede participante" value={filtros.sedeId} onChange={(e) => cambiar({ sedeId: e.target.value })}>
                <option value="">Todas</option>
                {sedesVisibles.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.nombre}
                  </option>
                ))}
              </CampoSeleccion>
            </>
          ) : null}
        </div>
        {carga.estado === 'esperando-rango' ? <p className="filtros-resumen">Elige el día inicial y el final (hasta 366 días, hora de Perú).</p> : null}
        {carga.estado === 'rango-invalido' ? (
          <Mensaje tipo="aviso" titulo="Revisa el rango de fechas">
            El rango puede abarcar como máximo 366 días. No se muestran cifras hasta que elijas un rango válido.
          </Mensaje>
        ) : null}
        {falloExportar ? (
          <Mensaje
            tipo="error"
            titulo="No se exportó el PDF"
            accion={
              <Boton variante="secundario" onClick={() => void exportar()} cargando={exportando}>
                Reintentar
              </Boton>
            }
          >
            {falloExportar}
          </Mensaje>
        ) : null}
      </section>
      {contenido}
      <Mensaje tipo="info" titulo="Cómo leer estos indicadores">
        Cuentan {ambito}.{' '}
        {rol === 'operador'
          ? `Para proteger a las personas, los grupos con menos de cinco incidentes se muestran como «${MENOS_DE_5}».`
          : 'Ves las cifras completas, también las menores de cinco.'}{' '}
        No incluyen datos personales ni sanitarios, ni cambian el orden de la bandeja.
        {rol === 'administrador'
          ? ' La variación compara con el periodo anterior de igual duración y con los mismos filtros; «Sin base» indica que ese periodo no tuvo casos.'
          : ''}
      </Mensaje>
    </div>
  );
}

/** Metricas que no van en las tarjetas superiores (propuesta del 07/12/2026: «Indicadores complementarios»). */
function Complementarios({ d, rol }: { d: Datos; rol: Rol }) {
  const id = useId();
  return (
    <section className="panel complementarios" aria-labelledby={id}>
      <div className="complementarios__titulo">
        <span className="titulo-con-icono__icono" aria-hidden="true">
          <Icono nombre="barras" />
        </span>
        <div>
          <h2 id={id}>Indicadores complementarios</h2>
          <p>Métricas adicionales para el seguimiento operativo.</p>
        </div>
      </div>
      <div className="complementarios__rejilla">
        <TarjetaIndicador compacta etiqueta="Descartados" valor={texto(d.cerrados.DESCARTADO)} nota="Del periodo; no cuentan como atención" icono="error" />
        <TarjetaIndicador
          compacta
          etiqueta="Tiempo hasta la asignación"
          valor={duracion(d.minutosHastaAsignacion)}
          nota={rol === 'operador' ? 'Promedio hasta que tu institución asume el caso' : 'Promedio hasta la primera asignación'}
          icono="reloj"
        />
        {d.minutosHastaCierre ? (
          <TarjetaIndicador
            compacta
            etiqueta="Tiempo hasta el cierre"
            valor={duracion(d.minutosHastaCierre.promedio)}
            nota={`Promedio desde el registro. Mediana: ${duracion(d.minutosHastaCierre.mediana)}`}
            icono="exito"
          />
        ) : null}
        {d.abiertosMas90 ? (
          <TarjetaIndicador compacta etiqueta="Abiertos más de 90 días" valor={texto(d.abiertosMas90)} nota="Del periodo, todavía sin cerrar" icono="aviso" />
        ) : null}
        {d.duplicados ? (
          <TarjetaIndicador compacta etiqueta="Duplicados vinculados" valor={texto(d.duplicados)} nota="Reportes unidos a otro caso; no suman al total" icono="enlace" />
        ) : null}
        {d.prioridadCorregida ? (
          <TarjetaIndicador compacta etiqueta="Prioridad corregida" valor={texto(d.prioridadCorregida)} nota="Casos cuya prioridad propuesta se revisó" icono="actualizar" />
        ) : null}
      </div>
    </section>
  );
}

/** Proporcion escrita «x % del total» cuando ambas cifras son visibles y el total no es cero. */
function delTotal(c: CeldaIndicador | undefined, total: CeldaIndicador): string | null {
  if (!c || 'oculto' in c || 'oculto' in total || total.valor === 0) return null;
  return `${((c.valor / total.valor) * 100).toLocaleString('es-PE', { maximumFractionDigits: 1 })} % del total`;
}

/**
 * Tarjetas superiores del Dashboard (propuesta del 07/12/2026): registrados, atendidos y en revision del
 * periodo; el administrador ve ademas la variacion frente al periodo anterior y los operadores activos.
 */
function Tarjetas({ d, rol, operadores }: { d: Datos; rol: Rol; operadores: number | null }) {
  const c = d.comparacion;
  return (
    <div className="kpi-grid">
      <TarjetaIndicador
        etiqueta="Incidentes registrados"
        valor={texto(d.total)}
        nota="En el periodo seleccionado"
        icono="portapapeles"
        variacion={c?.total}
      />
      <TarjetaIndicador
        etiqueta="Atendidos"
        valor={texto(d.cerrados.ATENDIDO)}
        nota={delTotal(d.cerrados.ATENDIDO, d.total) ?? 'Del periodo, cerrados como atendidos'}
        icono="exito"
        variacion={c?.atendidos}
      />
      <TarjetaIndicador
        etiqueta="En revisión"
        valor={texto(d.enRevision)}
        nota={delTotal(d.enRevision, d.total) ?? 'Del periodo, todavía en revisión'}
        icono="reloj"
        tono="aviso"
        variacion={c?.enRevision}
      />
      {rol === 'administrador' ? (
        <TarjetaIndicador
          etiqueta="Operadores activos"
          valor={operadores === null ? 'Sin datos' : operadores.toLocaleString('es-PE')}
          nota="Con acceso al área piloto"
          icono="usuarios"
        />
      ) : null}
    </div>
  );
}

function Contenido({ d, rol, onActualizar }: { d: Datos; rol: Rol; onActualizar: () => void }) {
  const vacio = !('oculto' in d.total) && d.total.valor === 0;
  const prioridades = (d.porPrioridad ?? []).map((g): GrupoIndicador => ({ ...g, nombre: PRIORIDAD[g.id as Prioridad]?.texto ?? g.nombre }));
  return (
    <>
      <p className="map-note" role="status">
        Del {fecha(d.periodo.desde)} al {fecha(d.periodo.hasta)} · Hora de Perú · Calculado: {fecha(d.calculadoEn)}.
        {d.limitadoAConservados ? ' Solo cuentan los incidentes que aún se conservan.' : ''}{' '}
        <Boton variante="enlace" onClick={onActualizar}>
          Actualizar
        </Boton>
      </p>
      {vacio ? (
        <p className="empty">No hay incidentes registrados en este periodo.</p>
      ) : (
        <>
          {d.serie ? <GraficoSerie titulo="Incidentes registrados en el tiempo" unidad={d.serie.unidad} grupos={d.serie.grupos} /> : null}
          <div className="grafico-rejilla">
            {d.porPrioridad ? (
              <GraficoBarras titulo="Por prioridad" encabezado="Prioridad" icono="bandera" grupos={prioridades} claseDe={(g) => CLASE_PRIORIDAD[g.id]} />
            ) : null}
            <GraficoBarras titulo="Por distrito" encabezado="Distrito" icono="ubicacion" grupos={d.porDistrito} />
            <GraficoBarras titulo="Por categoría" encabezado="Categoría" icono="capas" grupos={d.porCategoria} horizontal />
            <GraficoBarras titulo="Por día de la semana" encabezado="Día" icono="calendario" grupos={d.porDiaSemana} rotulo={(g) => g.nombre.slice(0, 3)} />
            <GraficoBarras titulo="Por franja horaria" encabezado="Franja" icono="reloj" grupos={d.porFranja} />
            {rol === 'administrador' && d.porInstitucion ? (
              <GraficoBarras
                titulo="Por institución principal"
                encabezado="Institución"
                icono="edificio"
                grupos={d.porInstitucion.map((g) => ({ ...g, nombre: INSTITUCION[g.id as TipoInstitucion] ?? g.nombre }))}
              />
            ) : null}
            {rol === 'administrador' && d.porSede ? <GraficoBarras titulo="Por sede participante" encabezado="Sede" icono="edificio" grupos={d.porSede} horizontal /> : null}
          </div>
          <Complementarios d={d} rol={rol} />
        </>
      )}
    </>
  );
}
