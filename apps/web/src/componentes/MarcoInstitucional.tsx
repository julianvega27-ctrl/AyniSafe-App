import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { Link, NavLink, useNavigate } from 'react-router';
import { api, type Aviso, type Rol, type SeccionPanel, type UsuarioInstitucional } from '../api/cliente';
import { Boton } from './Boton';
import { Icono } from './iconos';

/**
 * Marco institucional reproducido del origen (DESIGN.md): barra lateral, cabecera con campana y cuenta, y
 * area de trabajo. Solo presenta lo que la API autorizo; los destinos sin capacidad se declaran pendientes.
 */

export const ETIQUETA_ROL: Record<Rol, string> = { administrador: 'Administrador', operador: 'Operador' };

/** Simbolos decorativos del origen (aria-hidden): el nombre de cada destino siempre va en texto. */
const SIMBOLO: Record<string, string> = {
  inicio: '◫',
  incidentes: '▤',
  mapa: '◎',
  indicadores: '▥',
  historial: '↺',
  'instituciones-sedes': '▣',
  operadores: '◉',
  coberturas: '◌',
  categorias: '▦',
  reglas: '≡',
  contactos: '☎',
  cuentas: '◍',
};

/** Ruta de un destino del panel. Inicio es la raiz del rol. */
export const rutaSeccion = (rol: Rol, id: string): string => (id === 'inicio' ? `/panel/${rol}` : `/panel/${rol}/${id}`);

/** Cierra un desplegable con Escape (devolviendo el foco al disparador) o al pulsar fuera. */
function useDesplegable() {
  const [abierto, setAbierto] = useState(false);
  const area = useRef<HTMLDivElement>(null);
  const disparador = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!abierto) return;
    const fuera = (e: PointerEvent) => {
      if (!area.current?.contains(e.target as Node)) setAbierto(false);
    };
    const escape = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      setAbierto(false);
      disparador.current?.focus();
    };
    const foco = (e: FocusEvent) => {
      if (e.target instanceof Node && !area.current?.contains(e.target)) setAbierto(false);
    };
    document.addEventListener('pointerdown', fuera);
    document.addEventListener('keydown', escape);
    document.addEventListener('focusin', foco);
    return () => {
      document.removeEventListener('pointerdown', fuera);
      document.removeEventListener('keydown', escape);
      document.removeEventListener('focusin', foco);
    };
  }, [abierto]);
  return { abierto, setAbierto, area, disparador };
}

/** Intervalo de consulta de la campana con la pestana visible (ADR-011, documento 09 paso 6). */
export const INTERVALO_AVISOS_MS = 30_000;

/** Destino de un aviso del panel: el caso para el operador; Inicio para las tareas del administrador. */
function destinoAviso(rol: Rol, aviso: Aviso): string | null {
  if (rol === 'operador' && aviso.incidenteId) return `${rutaSeccion('operador', 'incidentes')}/${aviso.incidenteId}`;
  if (rol === 'administrador' && aviso.tipo.startsWith('ADMIN_')) return rutaSeccion('administrador', 'inicio');
  return null;
}

const fechaAviso = (iso: string): string =>
  new Date(iso).toLocaleString('es-PE', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'America/Lima' });

/**
 * Campana del origen (Notifications.jsx) con avisos reales por usuario (P8): contador de no leidos, sondeo
 * cada 30 s con la pestana visible y al recuperar el foco, lista de no leidos, marcar como leido al abrir y
 * region de estado para avisos nuevos. Leer un aviso no confirma recepcion ni atencion del caso.
 */
export function Campana({ rol, onSesionVencida }: { rol: Rol; onSesionVencida?: () => void }) {
  const { abierto, setAbierto, area, disparador } = useDesplegable();
  const id = useId();
  const navegar = useNavigate();
  const [avisos, setAvisos] = useState<readonly Aviso[] | null>(null);
  const [error, setError] = useState('');
  const [retirando, setRetirando] = useState(false);
  const [nuevo, setNuevo] = useState('');
  const conocidos = useRef<Set<string> | null>(null);

  const recargar = useCallback(async () => {
    try {
      const r = await api.avisos(true);
      if (r.tipo === 'ok') {
        const lista = r.datos.datos;
        if (conocidos.current !== null) {
          const llegado = lista.find((a) => !conocidos.current!.has(a.id));
          if (llegado) setNuevo(llegado.titulo);
        }
        conocidos.current = new Set(lista.map((a) => a.id));
        setAvisos(lista);
        setError('');
      } else if (r.tipo === 'error' && r.estado === 401) {
        onSesionVencida?.();
      } else {
        setError('No se pudieron actualizar los avisos.');
      }
    } catch {
      /* cancelada */
    }
  }, [onSesionVencida]);

  useEffect(() => {
    void recargar();
    let temporizador: number | undefined;
    const programar = () => {
      window.clearInterval(temporizador);
      if (document.visibilityState === 'visible') temporizador = window.setInterval(() => void recargar(), INTERVALO_AVISOS_MS);
    };
    const visible = () => {
      programar();
      if (document.visibilityState === 'visible') void recargar();
    };
    const foco = () => void recargar();
    programar();
    document.addEventListener('visibilitychange', visible);
    window.addEventListener('focus', foco);
    return () => {
      window.clearInterval(temporizador);
      document.removeEventListener('visibilitychange', visible);
      window.removeEventListener('focus', foco);
    };
  }, [recargar]);

  async function abrir(aviso: Aviso) {
    const r = await api.marcarAvisoLeido(aviso.id);
    if (r.tipo !== 'ok' && !(r.tipo === 'error' && r.estado === 404)) {
      setError('No se pudo marcar el aviso como leído.');
      return;
    }
    conocidos.current?.delete(aviso.id);
    setAvisos((actual) => (actual ?? []).filter((a) => a.id !== aviso.id));
    setAbierto(false);
    setNuevo('');
    const destino = destinoAviso(rol, aviso);
    if (destino) void navegar(destino);
  }

  async function marcarTodos() {
    const r = await api.marcarAvisosLeidos();
    if (r.tipo === 'ok') {
      // La lista se funde y colapsa antes de mostrar el estado vacio (sin espera con movimiento reducido).
      const reducido = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (!reducido) {
        setRetirando(true);
        await new Promise((fin) => window.setTimeout(fin, 180));
      }
      setAvisos([]);
      setRetirando(false);
    } else setError('No se pudieron marcar los avisos como leídos.');
  }

  const total = avisos?.length ?? null;
  return (
    <div className="notification-area" ref={area}>
      <button
        type="button"
        ref={disparador}
        className="notification-button"
        aria-label={total === null ? 'Avisos' : `Avisos: ${total} sin leer`}
        aria-expanded={abierto}
        aria-controls={id}
        onClick={() => {
          setAbierto((v) => !v);
          setNuevo('');
        }}
      >
        <span aria-hidden="true">🔔</span>
        <span>Avisos</span>
        {total ? <span className="notification-count">{total}</span> : null}
      </button>
      <div role="status" aria-live="polite" className={nuevo && !abierto ? 'notification-toast' : 'solo-lectores'}>
        {nuevo && !abierto ? `${nuevo} · Abre Avisos para verlo` : ''}
      </div>
      {abierto ? (
        <div id={id} className="notification-popover" role="region" aria-label="Avisos sin leer">
          <div className="notification-heading">
            <strong>
              Avisos sin leer
              {total ? <span className="notification-heading-count">{total}</span> : null}
            </strong>
            <span className="notification-heading-actions">
              {total ? (
                <button type="button" onClick={() => void marcarTodos()}>
                  Marcar todos
                </button>
              ) : null}
              <button type="button" onClick={() => void recargar()}>
                Actualizar
              </button>
            </span>
          </div>
          {error ? (
            <p className="notification-error" role="alert">
              {error}
            </p>
          ) : null}
          {avisos === null && !error ? <p className="notification-empty">Cargando avisos…</p> : null}
          {avisos && avisos.length ? (
            <div className={retirando ? 'notification-lista notification-lista--saliendo' : 'notification-lista'}>
            <div className="notification-list">
              {avisos.map((a) => (
                <button type="button" className="notification-entry" key={a.id} onClick={() => void abrir(a)}>
                  <span className="notification-dot" aria-hidden="true" />
                  <span className="notification-entry__texto">
                    <strong>{a.titulo}</strong>
                    <span>{a.mensaje}</span>
                    <small>{fechaAviso(a.creadoEn)}</small>
                  </span>
                </button>
              ))}
            </div>
            </div>
          ) : null}
          {avisos && !avisos.length ? <p className="notification-empty notification-empty--vacio">
              <Icono nombre="exito" />
              <span>No tienes avisos pendientes.</span>
            </p> : null}
        </div>
      ) : null}
    </div>
  );
}

/** Menu de cuenta del origen: identidad autorizada, enlace al perfil propio y cierre de sesion. */
export function MenuCuenta({ usuario, onSalir, saliendo }: { usuario: UsuarioInstitucional; onSalir: () => void; saliendo: boolean }) {
  const { abierto, setAbierto, area, disparador } = useDesplegable();
  const id = useId();
  const inicial = usuario.nombre.trim().charAt(0).toLocaleUpperCase('es') || 'U';
  return (
    <div className="account-area" ref={area}>
      <button
        type="button"
        ref={disparador}
        className="account-trigger"
        aria-expanded={abierto}
        aria-controls={id}
        onClick={() => setAbierto((v) => !v)}
      >
        <span className="avatar" aria-hidden="true">
          {inicial}
        </span>
        <span className="account-identity">
          <span className="solo-lectores">Cuenta de </span>
          <strong>{usuario.nombre}</strong>
          <small>{ETIQUETA_ROL[usuario.rol]}</small>
        </span>
        <span aria-hidden="true">⌄</span>
      </button>
      {abierto ? (
        <div id={id} className="account-options">
          <p className="account-summary">
            <strong>{usuario.nombre}</strong>
            <span>{usuario.correo}</span>
            <span>{ETIQUETA_ROL[usuario.rol]}</span>
            {usuario.correoVerificado ? null : <span className="account-aviso">Correo sin verificar</span>}
          </p>
          <div className="account-items">
            <Link className="account-item account-profile" to="/panel/perfil" onClick={() => setAbierto(false)}>
              <Icono nombre="usuario" />
              Mi perfil
            </Link>
            <Boton variante="enlace" className="account-item account-signout" onClick={onSalir} cargando={saliendo}>
              <Icono nombre="salir" />
              {saliendo ? 'Cerrando sesión…' : 'Cerrar sesión'}
            </Boton>
          </div>
        </div>
      ) : null}
    </div>
  );
}

interface PropsMarco {
  readonly rol?: Rol;
  readonly titulo: string;
  /** Secciones autorizadas por la API; vacio mientras carga o si no hay permiso. */
  readonly secciones?: readonly SeccionPanel[];
  readonly acciones?: ReactNode;
  readonly children: ReactNode;
}

export function MarcoInstitucional({ rol, titulo, secciones = [], acciones, children }: PropsMarco) {
  return (
    <div className="app-shell">
      <a className="saltar" href="#contenido">
        Saltar al contenido
      </a>
      <aside className="sidebar">
        <Link className="brand" to="/">
          <span className="brand-symbol brand-symbol--texto" aria-hidden="true">
            A
          </span>
          <span className="brand-text">
            <strong>AyniSafe</strong>
            <small>Panel institucional</small>
          </span>
        </Link>
        {rol && secciones.length > 0 ? (
          <>
            <div className="sidebar-label" aria-hidden="true">
              PLATAFORMA
            </div>
            <nav aria-label={`Secciones del ${titulo.toLowerCase()}`}>
              <ul className="sidebar-list">
                {secciones.map((s) => (
                  <li key={s.id}>
                    <NavLink to={rutaSeccion(rol, s.id)} end={s.id === 'inicio'} className={({ isActive }) => `nav-item${isActive ? ' active' : ''}`}>
                      <span className="nav-icon" aria-hidden="true">
                        {SIMBOLO[s.id] ?? '•'}
                      </span>
                      <span className="nav-text">
                        {s.titulo}
                        {s.disponible ? null : <small className="nav-pending">Aún no disponible</small>}
                      </span>
                    </NavLink>
                  </li>
                ))}
              </ul>
            </nav>
          </>
        ) : null}
        <div className="sidebar-footer">
          <p className="pilot">AyniSafe</p>
          <small>Cuidarnos es tarea de todos</small>
        </div>
      </aside>
      <div className="main-area">
        <header className="topbar">
          <div className="topbar-title">{titulo}</div>
          <div className="topbar-actions">{acciones}</div>
        </header>
        <main id="contenido" tabIndex={-1}>
          {children}
        </main>
      </div>
    </div>
  );
}
