import { useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Link } from 'react-router';
import { api, type PerfilInstitucional, type SeccionPanel } from '../api/cliente';
import { Boton } from '../componentes/Boton';
import { Campo, CampoContrasena } from '../componentes/Campo';
import { useTitulo } from '../componentes/Estructura';
import { FalloDeConexion } from '../componentes/FalloDeConexion';
import { Icono } from '../componentes/iconos';
import { Campana, ETIQUETA_ROL, MarcoInstitucional, MenuCuenta, rutaSeccion } from '../componentes/MarcoInstitucional';
import { Mensaje } from '../componentes/Mensaje';
import { useSesion } from '../sesion/SesionContexto';

const CONTRASENA_MIN = 15;
const CONTRASENA_MAX = 128;
const NOMBRE_MAX = 100;
const longitud = (texto: string): number => [...texto].length;

const fechaVerificacion = (iso: string): string =>
  new Date(iso).toLocaleDateString('es-PE', { dateStyle: 'long', timeZone: 'America/Lima' });

const vencimientoSesion = (iso: string): string => {
  const f = new Date(iso);
  const dia = f.toLocaleDateString('es-PE', { dateStyle: 'long', timeZone: 'America/Lima' });
  const hora = f.toLocaleTimeString('es-PE', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'America/Lima' });
  return `${dia} a las ${hora}`;
};

type Origen = 'nombre' | 'contrasena' | 'correo';
interface Tarjeta {
  readonly origen: Origen;
  readonly titulo: string;
  readonly texto: string;
}

type Carga =
  | { readonly estado: 'cargando' }
  | { readonly estado: 'listo'; readonly perfil: PerfilInstitucional }
  | { readonly estado: 'fallo'; readonly causa: 'red' | 'servicio' };

/** Lleva el foco al primer campo de un formulario (donde se origino una accion rechazada). */
function enfocarPrimero(formulario: HTMLFormElement | null): void {
  formulario?.querySelector<HTMLElement>('input')?.focus();
}

/**
 * Perfil del propio operador o administrador (`/panel/perfil`). Los datos salen de `GET /institucional/perfil`
 * (nunca de otra cuenta). Las contrasenas viven solo en el estado de cada formulario y se descartan al enviarse;
 * no se guardan en el navegador. Los errores de campo van en linea; una accion rechazada, como tarjeta con
 * «Aceptar», que devuelve el foco al formulario que la origino.
 */
export function Perfil() {
  useTitulo('Mi perfil');
  const { sesion, salir, expirar, actualizarUsuario } = useSesion();
  const [carga, setCarga] = useState<Carga>({ estado: 'cargando' });
  const [secciones, setSecciones] = useState<readonly SeccionPanel[]>([]);
  const [intento, setIntento] = useState(0);
  const [saliendo, setSaliendo] = useState(false);
  const [falloAlSalir, setFalloAlSalir] = useState(false);
  const [tarjeta, setTarjeta] = useState<Tarjeta | null>(null);

  const rol = sesion.estado === 'autenticado' ? sesion.usuario.rol : null;
  const formularios = useRef<Record<Origen, HTMLFormElement | null>>({ nombre: null, contrasena: null, correo: null });

  useEffect(() => {
    const control = new AbortController();
    api
      .perfilInstitucional(control.signal)
      .then((r) => {
        if (r.tipo === 'ok') setCarga({ estado: 'listo', perfil: r.datos });
        else if (r.tipo === 'error' && r.estado === 401) expirar();
        else setCarga({ estado: 'fallo', causa: r.tipo === 'red' ? 'red' : 'servicio' });
      })
      .catch(() => undefined);
    return () => control.abort();
  }, [intento, expirar]);

  // Las secciones del menu lateral las autoriza la API del rol; el perfil no las inventa.
  useEffect(() => {
    if (!rol) return;
    const control = new AbortController();
    api
      .panel(rol, control.signal)
      .then((r) => {
        if (r.tipo === 'ok') setSecciones(r.datos.secciones);
      })
      .catch(() => undefined);
    return () => control.abort();
  }, [rol]);

  const reintentar = useCallback(() => {
    setCarga({ estado: 'cargando' });
    setIntento((n) => n + 1);
  }, []);

  async function cerrarSesion() {
    setSaliendo(true);
    setFalloAlSalir(false);
    const r = await salir();
    setSaliendo(false);
    if (r.tipo !== 'ok') setFalloAlSalir(true);
  }

  const aceptarTarjeta = () => {
    const origen = tarjeta?.origen;
    setTarjeta(null);
    // Espera a que la tarjeta desaparezca y devuelve el foco al formulario que la origino.
    if (origen) window.setTimeout(() => enfocarPrimero(formularios.current[origen]), 0);
  };

  const usuario = sesion.estado === 'autenticado' ? sesion.usuario : null;
  const acciones = usuario ? (
    <>
      <Campana rol={usuario.rol} onSesionVencida={expirar} />
      <MenuCuenta usuario={usuario} onSalir={() => void cerrarSesion()} saliendo={saliendo} />
    </>
  ) : null;

  return (
    <MarcoInstitucional rol={rol ?? undefined} titulo={rol === 'administrador' ? 'Panel del administrador' : 'Panel del operador'} secciones={secciones} acciones={acciones}>
      {rol ? (
        <nav className="migas" aria-label="Ruta de navegación">
          <Link to={rutaSeccion(rol, 'inicio')}>Inicio</Link>
          <span aria-hidden="true">›</span>
          <span aria-current="page">Mi perfil</span>
        </nav>
      ) : null}
      <header className="perfil-cabecera">
        <span className="avatar perfil-avatar" aria-hidden="true">
          {(usuario?.nombre.trim().charAt(0) || 'U').toLocaleUpperCase('es')}
        </span>
        <div>
          <div className="perfil-titular">
            <h1>Mi perfil</h1>
            {rol ? <span className="perfil-rol">{ETIQUETA_ROL[rol]}</span> : null}
          </div>
          <p>Gestiona tu información personal y la seguridad de tu cuenta. Solo tú ves y cambias esta información.</p>
        </div>
      </header>

      {falloAlSalir ? (
        <Mensaje tipo="error" titulo="No pudimos cerrar tu sesión">
          No pudimos confirmar el cierre, así que tu sesión puede seguir abierta. Inténtalo de nuevo desde el menú de tu cuenta.
        </Mensaje>
      ) : null}

      {tarjeta ? (
        <Mensaje
          tipo="error"
          titulo={tarjeta.titulo}
          accion={
            <Boton variante="secundario" onClick={aceptarTarjeta}>
              Aceptar
            </Boton>
          }
        >
          {tarjeta.texto}
        </Mensaje>
      ) : null}

      {carga.estado === 'cargando' ? (
        <p role="status" className="pendiente">
          <Icono nombre="reloj" />
          <span>Cargando tu perfil…</span>
        </p>
      ) : null}
      {carga.estado === 'fallo' ? <FalloDeConexion tipo={carga.causa} onReintentar={reintentar} /> : null}

      {carga.estado === 'listo' ? (
        <div className="perfil-rejilla">
          <section className="panel perfil-personal" aria-labelledby="titulo-personal">
            <div className="panel-heading perfil-titulo">
              <Icono nombre="usuario" />
              <h2 id="titulo-personal">Información personal</h2>
            </div>
            <SeccionPersonal
              perfil={carga.perfil}
              venceEn={sesion.estado === 'autenticado' ? sesion.venceEn : undefined}
              registrar={(f) => {
                formularios.current.nombre = f;
                formularios.current.correo = f;
              }}
              onActualizado={(perfil) => {
                setCarga({ estado: 'listo', perfil });
                actualizarUsuario({ nombre: perfil.nombre });
              }}
              onSolicitado={() => setIntento((n) => n + 1)}
              onRechazo={setTarjeta}
              onSesionVencida={expirar}
            />
          </section>
          <div className="perfil-lateral">
            <section className="panel" aria-labelledby="titulo-seguridad">
              <div className="panel-heading perfil-titulo">
                <Icono nombre="candado" />
                <h2 id="titulo-seguridad">Seguridad</h2>
              </div>
              <SeccionContrasena registrar={(f) => (formularios.current.contrasena = f)} onRechazo={setTarjeta} onSesionVencida={expirar} />
            </section>
            <ResumenCuenta perfil={carga.perfil} />
          </div>
        </div>
      ) : null}
    </MarcoInstitucional>
  );
}

interface PropsSeccion {
  readonly registrar: (formulario: HTMLFormElement | null) => void;
  readonly onRechazo: (tarjeta: Tarjeta) => void;
  readonly onSesionVencida: () => void;
}

function Dato({ etiqueta, children }: { etiqueta: string; children: ReactNode }) {
  return (
    <div className="perfil-dato">
      <dt>{etiqueta}</dt>
      <dd>{children}</dd>
    </div>
  );
}

function ResumenCuenta({ perfil }: { perfil: PerfilInstitucional }) {
  return (
    <section className="panel" aria-labelledby="titulo-cuenta">
      <div className="panel-heading perfil-titulo">
        <Icono nombre="info" />
        <h2 id="titulo-cuenta">Información de la cuenta</h2>
      </div>
      <p className={`perfil-estado-bloque perfil-estado-bloque--${perfil.correoVerificado ? 'verificado' : 'pendiente'}`}>
        <Icono nombre={perfil.correoVerificado ? 'exito' : 'aviso'} />
        <span>
          <strong>{perfil.correoVerificado ? 'Correo verificado' : 'Correo sin verificar'}</strong>
          <span className="perfil-estado">
            {perfil.correoVerificado && perfil.correoVerificadoEn
              ? `Verificado el ${fechaVerificacion(perfil.correoVerificadoEn)}`
              : 'Confirma tu correo desde tu cuenta de correo, o pide el cambio otra vez.'}
          </span>
        </span>
      </p>
      <dl className="perfil-datos">
        <Dato etiqueta="Rol">{ETIQUETA_ROL[perfil.rol]}</Dato>
        {perfil.institucion ? <Dato etiqueta="Institución">{perfil.institucion.nombre}</Dato> : null}
        {perfil.sede ? <Dato etiqueta="Sede">{perfil.sede.nombre}</Dato> : null}
      </dl>
    </section>
  );
}

function SeccionPersonal({
  perfil,
  venceEn,
  registrar,
  onActualizado,
  onSolicitado,
  onRechazo,
  onSesionVencida,
}: PropsSeccion & {
  perfil: PerfilInstitucional;
  venceEn: string | undefined;
  onActualizado: (p: PerfilInstitucional) => void;
  onSolicitado: () => void;
}) {
  const [nombre, setNombre] = useState(perfil.nombre);
  const [correo, setCorreo] = useState(perfil.correo);
  const [actual, setActual] = useState('');
  const [errores, setErrores] = useState<Record<string, string>>({});
  const [resultado, setResultado] = useState<'nombre' | 'correo' | 'nada' | null>(null);
  const [enviando, setEnviando] = useState(false);
  const enCurso = useRef(false);
  const formulario = useRef<HTMLFormElement | null>(null);

  const cambioNombre = nombre.trim() !== perfil.nombre;
  const cambioCorreo = correo.trim().toLowerCase() !== perfil.correo.toLowerCase();

  // Foco en el primer campo con error tras validar.
  useEffect(() => {
    if (Object.keys(errores).length > 0) formulario.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
  }, [errores]);

  function cancelar() {
    setNombre(perfil.nombre);
    setCorreo(perfil.correo);
    setActual('');
    setErrores({});
    setResultado(null);
  }

  async function guardar(evento: FormEvent) {
    evento.preventDefault();
    if (enCurso.current) return;
    setResultado(null);
    const limpio = nombre.trim();
    const e: Record<string, string> = {};
    if (limpio === '') e.nombre = 'Ingresa tu nombre.';
    else if (longitud(limpio) > NOMBRE_MAX) e.nombre = `El nombre admite hasta ${NOMBRE_MAX} caracteres.`;
    if (correo.trim() === '') e.correo = 'Ingresa tu correo.';
    if (cambioCorreo && correo.trim() !== '' && actual === '') e.actual = 'Ingresa tu contraseña actual para cambiar el correo.';
    setErrores(e);
    if (Object.keys(e).length > 0) return;
    if (!cambioNombre && !cambioCorreo) return setResultado('nada');

    enCurso.current = true;
    setEnviando(true);
    try {
      if (cambioNombre) {
        const r = await api.actualizarNombrePerfil(limpio);
        if (r.tipo === 'ok') {
          setNombre(r.datos.nombre);
          setResultado('nombre');
          onActualizado(r.datos);
        } else if (r.tipo === 'error' && r.estado === 401) return onSesionVencida();
        else if (r.tipo === 'error' && r.estado === 400) return setErrores({ nombre: r.campos?.nombre ?? 'Revisa el nombre.' });
        else return onRechazo({ origen: 'nombre', titulo: 'No se pudo guardar tu nombre', texto: 'Inténtalo de nuevo en unos momentos.' });
      }
      if (cambioCorreo) {
        const r = await api.solicitarCambioCorreo(actual, correo.trim());
        if (r.tipo === 'ok') {
          // El correo vigente no cambia hasta confirmar el enlace: el campo vuelve a mostrarlo.
          setCorreo(perfil.correo);
          setActual('');
          setResultado('correo');
          onSolicitado();
        } else if (r.tipo === 'error' && r.estado === 401) onSesionVencida();
        else if (r.tipo === 'error' && r.estado === 400) {
          setErrores({ ...(r.campos?.correoNuevo ? { correo: r.campos.correoNuevo } : {}), ...(r.campos?.contrasenaActual ? { actual: r.campos.contrasenaActual } : {}) });
        } else if (r.tipo === 'error' && r.estado === 429) {
          onRechazo({ origen: 'correo', titulo: 'Demasiados intentos', texto: 'Espera unos minutos antes de volver a intentarlo.' });
        } else if (r.tipo === 'error' && r.codigo === 'INVALID_CURRENT_PASSWORD') {
          setActual('');
          onRechazo({ origen: 'correo', titulo: 'No se pudo pedir el cambio de correo', texto: 'Revisa tu contraseña actual e inténtalo de nuevo.' });
        } else {
          onRechazo({ origen: 'correo', titulo: 'No se pudo pedir el cambio de correo', texto: 'Tu correo no cambió. Inténtalo de nuevo en unos momentos.' });
        }
      }
    } finally {
      enCurso.current = false;
      setEnviando(false);
    }
  }

  return (
    <form
      className="perfil-formulario perfil-personal__form"
      ref={(f) => {
        formulario.current = f;
        registrar(f);
      }}
      onSubmit={(ev) => void guardar(ev)}
      noValidate
    >
      <Campo
        etiqueta="Nombre"
        name="nombre"
        autoComplete="name"
        value={nombre}
        onChange={(ev) => {
          setNombre(ev.target.value);
          setResultado(null);
        }}
        error={errores.nombre}
      />
      <Campo
        etiqueta="Correo electrónico"
        type="email"
        name="correo"
        autoComplete="email"
        inputMode="email"
        ayuda={
          cambioCorreo
            ? 'Enviaremos un enlace a la dirección nueva. Tu correo vigente no cambia hasta que lo confirmes.'
            : undefined
        }
        value={correo}
        onChange={(ev) => {
          setCorreo(ev.target.value);
          setResultado(null);
        }}
        error={errores.correo}
      />
      {cambioCorreo ? (
        <CampoContrasena
          etiqueta="Contraseña actual"
          ayuda="La pedimos solo para cambiar el correo."
          name="contrasenaActualCorreo"
          autoComplete="current-password"
          value={actual}
          onChange={(ev) => setActual(ev.target.value)}
          error={errores.actual}
        />
      ) : null}
      {perfil.cambioCorreoPendiente && !cambioCorreo && resultado !== 'correo' ? (
        <Mensaje tipo="info" titulo="Hay un cambio de correo pendiente">
          Falta confirmar el enlace enviado a la dirección nueva. Tu correo vigente sigue siendo {perfil.correo}. Si no te llegó, escribe la dirección otra vez y guarda: el enlace
          anterior dejará de servir.
        </Mensaje>
      ) : null}
      {resultado === 'correo' ? (
        <Mensaje tipo="exito" titulo="Solicitud recibida">
          Si la dirección está disponible, enviamos un enlace a ella (vale 24 horas) y un aviso a tu correo actual. Tu correo vigente no cambia hasta confirmarlo.
        </Mensaje>
      ) : null}
      {venceEn ? (
        <div className="perfil-sesion">
          <div className="perfil-sesion__campos">
            <Campo etiqueta="Tu sesión vence" readOnly value={vencimientoSesion(venceEn)} />
            <Campo etiqueta="Zona horaria" readOnly value="Hora de Perú (UTC-5)" />
          </div>
          <p className="perfil-estado">Después tendrás que ingresar de nuevo. Si usas un equipo compartido, cierra sesión al terminar.</p>
        </div>
      ) : null}
      <div className="perfil-acciones-form">
        <Boton variante="secundario" onClick={cancelar}>
          Cancelar
        </Boton>
        <Boton type="submit" cargando={enviando}>
          {enviando ? 'Guardando…' : 'Guardar cambios'}
        </Boton>
      </div>
      {resultado === 'nombre' ? (
        <p role="status" className="perfil-confirmacion">
          <Icono nombre="exito" />
          <span>Nombre guardado.</span>
        </p>
      ) : null}
      {resultado === 'nada' ? (
        <p role="status" className="perfil-estado">
          No hay cambios por guardar.
        </p>
      ) : null}
    </form>
  );
}

function SeccionContrasena({ registrar, onRechazo, onSesionVencida }: PropsSeccion) {
  const [actual, setActual] = useState('');
  const [nueva, setNueva] = useState('');
  const [confirmacion, setConfirmacion] = useState('');
  const [errores, setErrores] = useState<Record<string, string>>({});
  const [listo, setListo] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const enCurso = useRef(false);
  const formulario = useRef<HTMLFormElement | null>(null);

  // Foco en el primer campo con error tras validar.
  useEffect(() => {
    if (Object.keys(errores).length > 0) formulario.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
  }, [errores]);

  async function enviar(evento: FormEvent) {
    evento.preventDefault();
    if (enCurso.current) return;
    setListo(false);
    const e: Record<string, string> = {};
    if (actual === '') e.actual = 'Ingresa tu contraseña actual.';
    const n = longitud(nueva);
    if (n < CONTRASENA_MIN || n > CONTRASENA_MAX) e.nueva = `La contraseña nueva debe tener entre ${CONTRASENA_MIN} y ${CONTRASENA_MAX} caracteres.`;
    else if (nueva === actual) e.nueva = 'La contraseña nueva debe ser distinta de la actual.';
    if (confirmacion !== nueva) e.confirmacion = 'La confirmación no coincide con la contraseña nueva.';
    setErrores(e);
    if (Object.keys(e).length > 0) return;

    enCurso.current = true;
    setEnviando(true);
    try {
      const r = await api.cambiarContrasenaPerfil(actual, nueva);
      if (r.tipo === 'ok') {
        setActual('');
        setNueva('');
        setConfirmacion('');
        setListo(true);
      } else if (r.tipo === 'error' && r.estado === 401) onSesionVencida();
      else if (r.tipo === 'error' && r.estado === 400) {
        setErrores({ ...(r.campos?.contrasenaActual ? { actual: r.campos.contrasenaActual } : {}), ...(r.campos?.contrasenaNueva ? { nueva: r.campos.contrasenaNueva } : {}) });
      } else if (r.tipo === 'error' && r.estado === 429) {
        onRechazo({
          origen: 'contrasena',
          titulo: 'Demasiados intentos',
          texto: `${r.reintentarEn ? `Espera ${Math.ceil(r.reintentarEn / 60)} minuto(s)` : 'Espera unos minutos'} antes de volver a intentarlo.`,
        });
      } else if (r.tipo === 'error' && r.codigo === 'INVALID_CURRENT_PASSWORD') {
        setActual('');
        onRechazo({ origen: 'contrasena', titulo: 'No se pudo cambiar la contraseña', texto: 'Revisa tu contraseña actual e inténtalo de nuevo.' });
      } else {
        onRechazo({ origen: 'contrasena', titulo: 'No se pudo cambiar la contraseña', texto: 'Tu contraseña no cambió. Inténtalo de nuevo en unos momentos.' });
      }
    } finally {
      enCurso.current = false;
      setEnviando(false);
    }
  }

  return (
    <>
      <p className="perfil-ayuda-seguridad">
        <Icono nombre="info" />
        <span>Cámbiala si crees que tu cuenta puede estar en riesgo. Al hacerlo, las demás sesiones se cierran y esta sigue abierta.</span>
      </p>
      <form
        className="perfil-formulario"
        ref={(f) => {
          formulario.current = f;
          registrar(f);
        }}
        onSubmit={(e) => void enviar(e)}
        noValidate
      >
        <CampoContrasena etiqueta="Contraseña actual" name="contrasenaActual" autoComplete="current-password" value={actual} onChange={(ev) => setActual(ev.target.value)} error={errores.actual} />
        <CampoContrasena
          etiqueta="Contraseña nueva"
          ayuda={`Entre ${CONTRASENA_MIN} y ${CONTRASENA_MAX} caracteres. Puedes usar espacios.`}
          name="contrasenaNueva"
          autoComplete="new-password"
          value={nueva}
          onChange={(ev) => setNueva(ev.target.value)}
          error={errores.nueva}
        />
        <CampoContrasena etiqueta="Confirmar contraseña nueva" name="confirmacion" autoComplete="new-password" value={confirmacion} onChange={(ev) => setConfirmacion(ev.target.value)} error={errores.confirmacion} />
        <div className="perfil-acciones-form">
          <Boton type="submit" cargando={enviando}>
            {enviando ? 'Cambiando…' : 'Cambiar contraseña'}
          </Boton>
        </div>
        {listo ? (
          <p role="status" className="perfil-confirmacion">
            <Icono nombre="exito" />
            <span>Contraseña cambiada. Las demás sesiones se cerraron.</span>
          </p>
        ) : null}
      </form>
    </>
  );
}
