import { useEffect, useState } from 'react';
import { api, type ResumenPanel } from '../../api/cliente';
import { Boton } from '../../componentes/Boton';
import { FalloDeConexion } from '../../componentes/FalloDeConexion';
import { Icono } from '../../componentes/iconos';
import { Metrica } from '../../componentes/Metrica';
import { fecha } from '../incidentes/etiquetas';
import { InicioOperador } from './InicioOperador';

type Carga =
  | { readonly estado: 'cargando' }
  | { readonly estado: 'listo'; readonly datos: ResumenPanel }
  | { readonly estado: 'fallo'; readonly causa: 'red' | 'servicio' }
  | { readonly estado: 'sin-ambito' };

/**
 * Inicio del panel (P8): composicion del Dashboard del origen con las cifras de `GET /panel/resumen`,
 * calculadas en el ambito del rol. Sin datos de ejemplo: un cero es un cero calculado.
 */
export function InicioPanel({ onSesionVencida }: { onSesionVencida?: () => void }) {
  const [carga, setCarga] = useState<Carga>({ estado: 'cargando' });
  const [intento, setIntento] = useState(0);

  useEffect(() => {
    const control = new AbortController();
    api
      .resumenPanel(control.signal)
      .then((r) => {
        if (r.tipo === 'ok') setCarga({ estado: 'listo', datos: r.datos });
        else if (r.tipo === 'error' && r.estado === 401) onSesionVencida?.();
        else if (r.tipo === 'error' && r.estado === 403) setCarga({ estado: 'sin-ambito' });
        else setCarga({ estado: 'fallo', causa: r.tipo === 'red' ? 'red' : 'servicio' });
      })
      .catch(() => undefined);
    return () => control.abort();
  }, [intento, onSesionVencida]);

  if (carga.estado === 'cargando') {
    return (
      <p role="status" className="pendiente">
        <Icono nombre="reloj" />
        <span>Calculando el resumen…</span>
      </p>
    );
  }
  if (carga.estado === 'fallo') {
    return (
      <FalloDeConexion
        tipo={carga.causa}
        onReintentar={() => {
          setCarga({ estado: 'cargando' });
          setIntento((n) => n + 1);
        }}
      />
    );
  }
  if (carga.estado === 'sin-ambito') {
    return <p className="empty">Tu cuenta no tiene una sede habilitada; no hay resumen que mostrar.</p>;
  }
  const d = carga.datos;
  const nota = 'Últimos siete días · Hora de Perú';
  if (d.rol === 'operador') return <InicioOperador datos={d} />;
  return (
    <div className="page-stack">
      {/* Ajustes Sprint 2: el promedio «Tiempo hasta la asignación» no se muestra en el inicio del administrador. */}
      <div className="metric-grid metric-grid--tres">
        <Metrica etiqueta="Designaciones pendientes" valor={String(d.designacionesPendientes)} nota="Casos abiertos sin sede asignada" />
        <Metrica etiqueta="Reasignaciones pendientes" valor={String(d.reasignacionesPendientes)} nota="Responsables que ya no están disponibles" />
        <Metrica etiqueta="Sedes operativas" valor={String(d.sedesOperativas)} nota={`Operadores activos: ${d.operadoresActivos}`} />
      </div>
      <div className="metric-grid">
        <Metrica etiqueta="Registrados" valor={String(d.porEstado.REGISTRADO)} nota="Abiertos en el área piloto" />
        <Metrica etiqueta="En revisión" valor={String(d.porEstado.EN_REVISION)} nota="Abiertos en el área piloto" />
        <Metrica etiqueta="En atención" valor={String(d.porEstado.EN_ATENCION)} nota="Abiertos en el área piloto" />
        <Metrica
          etiqueta="Cerrados"
          valor={String(d.cerrados7d.ATENDIDO + d.cerrados7d.DESCARTADO)}
          nota={`Atendidos: ${d.cerrados7d.ATENDIDO} · Descartados: ${d.cerrados7d.DESCARTADO}`}
        />
      </div>
      <p className="map-note">
        Área piloto · {nota} · Calculado: {fecha(d.calculadoEn)}. Sin datos sanitarios ni descripciones.{' '}
        <Boton variante="enlace" onClick={() => setIntento((n) => n + 1)}>
          Actualizar
        </Boton>
      </p>
    </div>
  );
}
