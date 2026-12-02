import { Fragment, useEffect, useState, type ReactNode } from 'react';
import { api, type CeldaIndicador, type GrupoIndicador, type IndicadoresPanel as Datos, type PeriodoIndicadores, type Rol } from '../../api/cliente';
import { Boton } from '../../componentes/Boton';
import { CampoSeleccion } from '../../componentes/Campo';
import { FalloDeConexion } from '../../componentes/FalloDeConexion';
import { Icono } from '../../componentes/iconos';
import { Mensaje } from '../../componentes/Mensaje';
import { Metrica } from '../../componentes/Metrica';
import { fecha } from '../incidentes/etiquetas';

const PERIODOS: readonly (readonly [PeriodoIndicadores, string])[] = [
  [7, 'Últimos 7 días'],
  [30, 'Últimos 30 días'],
  [90, 'Últimos 90 días'],
];
export const MENOS_DE_5 = 'Menos de 5';

type Carga =
  | { readonly estado: 'cargando' }
  | { readonly estado: 'listo'; readonly datos: Datos }
  | { readonly estado: 'fallo'; readonly causa: 'red' | 'servicio' }
  | { readonly estado: 'sin-ambito' };

const texto = (c: CeldaIndicador) => ('oculto' in c ? MENOS_DE_5 : c.valor.toLocaleString('es-PE'));

/**
 * Una dimension como lista clave-valor (`.kv` del resumen del incidente): nombre del grupo y su cifra. Se
 * apila en pantallas estrechas sin desplazamiento horizontal (la tabla `.table-wrap` exige 44rem).
 */
function ListaDimension({ id, titulo, grupos }: { id: string; titulo: string; grupos: readonly GrupoIndicador[] }) {
  return (
    <section className="panel" aria-labelledby={id}>
      <div className="panel-heading">
        <h2 id={id}>{titulo}</h2>
      </div>
      {grupos.length ? (
        <dl className="kv" aria-labelledby={id}>
          {grupos.map((g) => (
            <Fragment key={g.id}>
              <dt>{g.nombre}</dt>
              <dd>{'oculto' in g ? MENOS_DE_5 : <strong>{g.valor.toLocaleString('es-PE')}</strong>}</dd>
            </Fragment>
          ))}
        </dl>
      ) : (
        <p className="empty">Sin incidentes en este periodo.</p>
      )}
    </section>
  );
}

/**
 * Indicadores del panel (cambio 9; RF21, RF27; documento 11 §9): cifras agregadas de `GET /panel/indicadores`
 * en el ambito del rol. Los grupos con menos de cinco incidentes llegan ocultos y se muestran como tales; no
 * hay cifras de ejemplo ni graficos nuevos.
 */
export function IndicadoresPanel({ rol, onSesionVencida }: { rol: Rol; onSesionVencida?: () => void }) {
  const [periodo, setPeriodo] = useState<PeriodoIndicadores>(30);
  const [carga, setCarga] = useState<Carga>({ estado: 'cargando' });
  const [intento, setIntento] = useState(0);

  useEffect(() => {
    const control = new AbortController();
    setCarga({ estado: 'cargando' });
    api
      .indicadoresPanel(periodo, control.signal)
      .then((r) => {
        if (r.tipo === 'ok') setCarga({ estado: 'listo', datos: r.datos });
        else if (r.tipo === 'error' && r.estado === 401) onSesionVencida?.();
        else if (r.tipo === 'error' && r.estado === 403) setCarga({ estado: 'sin-ambito' });
        else setCarga({ estado: 'fallo', causa: r.tipo === 'red' ? 'red' : 'servicio' });
      })
      .catch(() => undefined);
    return () => control.abort();
  }, [periodo, intento, onSesionVencida]);

  const ambito = rol === 'operador' ? 'los incidentes en que participa tu sede dentro de su ámbito' : 'los incidentes de toda el área piloto';

  let contenido: ReactNode;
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
  } else {
    const d = carga.datos;
    const vacio = !('oculto' in d.total) && d.total.valor === 0;
    contenido = (
      <>
        <p className="map-note" role="status">
          Del {fecha(d.periodo.desde)} al {fecha(d.periodo.hasta)} · Hora de Perú · Calculado: {fecha(d.calculadoEn)}.{' '}
          <Boton variante="enlace" onClick={() => setIntento((n) => n + 1)}>
            Actualizar
          </Boton>
        </p>
        {vacio ? (
          <p className="empty">No hay incidentes registrados en este periodo.</p>
        ) : (
          <>
            <div className="metric-grid">
              <Metrica etiqueta="Incidentes" valor={texto(d.total)} nota="Registrados en el periodo, sin duplicados vinculados" />
              <Metrica etiqueta="Atendidos" valor={texto(d.cerrados.ATENDIDO)} nota="De los incidentes del periodo, cerrados como atendidos" />
              <Metrica etiqueta="Descartados" valor={texto(d.cerrados.DESCARTADO)} nota="De los incidentes del periodo; no cuentan como atención" />
              <Metrica
                etiqueta="Tiempo hasta la asignación"
                valor={d.minutosHastaAsignacion === null ? 'Sin datos suficientes' : `${d.minutosHastaAsignacion.toLocaleString('es-PE')} min`}
                nota={rol === 'operador' ? 'Promedio hasta que tu institución asume el caso' : 'Promedio hasta la primera asignación'}
              />
            </div>
            <ListaDimension id="titulo-ind-distrito" titulo="Por distrito" grupos={d.porDistrito} />
            <ListaDimension id="titulo-ind-categoria" titulo="Por categoría" grupos={d.porCategoria} />
            <ListaDimension id="titulo-ind-dia" titulo="Por día de la semana" grupos={d.porDiaSemana} />
            <ListaDimension id="titulo-ind-franja" titulo="Por franja horaria" grupos={d.porFranja} />
          </>
        )}
      </>
    );
  }

  return (
    <div className="page-stack">
      <Mensaje tipo="info" titulo="Cómo leer estos indicadores">
        Cuentan {ambito}. Para proteger a las personas, los grupos con menos de cinco incidentes se muestran como «{MENOS_DE_5}». No
        incluyen datos personales ni sanitarios, ni cambian el orden de la bandeja.
      </Mensaje>
      <section className="panel" aria-labelledby="titulo-periodo-ind">
        <div className="panel-heading">
          <h2 id="titulo-periodo-ind">Periodo</h2>
        </div>
        <div className="map-filters">
          <CampoSeleccion etiqueta="Periodo" value={String(periodo)} onChange={(e) => setPeriodo(Number(e.target.value) as PeriodoIndicadores)}>
            {PERIODOS.map(([v, t]) => (
              <option key={v} value={v}>
                {t}
              </option>
            ))}
          </CampoSeleccion>
        </div>
      </section>
      {contenido}
    </div>
  );
}
