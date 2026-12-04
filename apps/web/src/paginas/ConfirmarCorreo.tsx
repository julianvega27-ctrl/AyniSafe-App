import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { api } from '../api/cliente';
import { Boton, BotonEnlace } from '../componentes/Boton';
import { Campo } from '../componentes/Campo';
import { Estructura, useTitulo } from '../componentes/Estructura';
import { FalloDeConexion } from '../componentes/FalloDeConexion';
import { Logo } from '../componentes/Logo';
import { Mensaje } from '../componentes/Mensaje';
import { useSesion } from '../sesion/SesionContexto';

const TOKEN_EN_FRAGMENTO = /^#t=([A-Za-z0-9_-]{20,200})$/;
const FORMATO_CODIGO = /^[A-Za-z0-9_-]{20,200}$/;

type Fase =
  | { readonly fase: 'sin-codigo' }
  | { readonly fase: 'confirmando' }
  | { readonly fase: 'listo' }
  | { readonly fase: 'enlace'; readonly motivo: 'usado' | 'vencido' | 'invalido' }
  | { readonly fase: 'ocupado' }
  | { readonly fase: 'conexion'; readonly causa: 'red' | 'servicio' }
  | { readonly fase: 'espera'; readonly segundos?: number };

/**
 * Confirmacion del enlace de cambio de correo (`/confirmar-correo#t=...`). El token llega en el fragmento, que no
 * viaja al servidor: se lee, se quita de la barra de direcciones y del historial y se conserva SOLO en memoria. No
 * se muestra en la interfaz. Abrir el enlace ya confirma el cambio (la API lo aplica una sola vez); la sesion que
 * hubiera abierta se mantiene.
 */
export function ConfirmarCorreo() {
  useTitulo('Confirma tu correo');
  const { sesion, restaurar } = useSesion();
  const token = useRef<string | null>(null);
  const iniciado = useRef(false);
  const refrescado = useRef(false);
  const [fase, setFase] = useState<Fase>({ fase: 'confirmando' });
  const [codigo, setCodigo] = useState('');
  const [errorCodigo, setErrorCodigo] = useState<string | undefined>();
  const autenticado = sesion.estado === 'autenticado';

  const confirmar = useCallback(async () => {
    if (token.current === null) {
      setFase({ fase: 'sin-codigo' });
      return;
    }
    setFase({ fase: 'confirmando' });
    const r = await api.confirmarCambioCorreo(token.current);
    if (r.tipo === 'ok') {
      token.current = null;
      setFase({ fase: 'listo' });
    } else if (r.tipo === 'red' || r.tipo === 'servicio') {
      setFase({ fase: 'conexion', causa: r.tipo });
    } else if (r.estado === 410) {
      token.current = null;
      setFase({ fase: 'enlace', motivo: r.codigo === 'TOKEN_EXPIRED' ? 'vencido' : 'usado' });
    } else if (r.estado === 409) {
      token.current = null;
      setFase({ fase: 'ocupado' });
    } else if (r.estado === 429) {
      setFase({ fase: 'espera', segundos: r.reintentarEn });
    } else {
      token.current = null;
      setFase({ fase: 'enlace', motivo: 'invalido' });
    }
  }, []);

  useEffect(() => {
    // Una sola confirmacion por apertura del enlace, aunque React repita el efecto en desarrollo.
    if (iniciado.current) return;
    iniciado.current = true;
    const coincide = TOKEN_EN_FRAGMENTO.exec(window.location.hash);
    if (coincide) {
      token.current = coincide[1] ?? null;
      window.history.replaceState(null, '', window.location.pathname);
    }
    void confirmar();
  }, [confirmar]);

  // Con una sesion abierta, el menu de cuenta debe mostrar el correo nuevo.
  useEffect(() => {
    if (fase.fase !== 'listo' || !autenticado || refrescado.current) return;
    refrescado.current = true;
    void restaurar();
  }, [fase.fase, autenticado, restaurar]);

  function usarCodigo(evento: FormEvent) {
    evento.preventDefault();
    const limpio = codigo.trim();
    if (!FORMATO_CODIGO.test(limpio)) {
      setErrorCodigo('El código no tiene el formato esperado. Cópialo completo desde el correo.');
      return;
    }
    setErrorCodigo(undefined);
    token.current = limpio;
    setCodigo('');
    void confirmar();
  }

  const destino = autenticado ? '/panel/perfil' : '/acceso';

  return (
    <Estructura>
      <section className="tarjeta tarjeta--formulario login-card" aria-labelledby="titulo-confirmar-correo">
        <p className="login-identity"><Logo />AyniSafe</p>
        <h1 id="titulo-confirmar-correo">Confirma tu correo</h1>

        {fase.fase === 'confirmando' ? <p role="status">Confirmando tu correo nuevo…</p> : null}

        {fase.fase === 'sin-codigo' ? (
          <form onSubmit={usarCodigo} noValidate>
            <Mensaje tipo="info" titulo="Necesitamos tu código">
              Abre el enlace del correo que enviamos a la dirección nueva o pega aquí el código que aparece en él.
            </Mensaje>
            <Campo
              etiqueta="Código del correo"
              name="codigo"
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              value={codigo}
              onChange={(e) => setCodigo(e.target.value)}
              error={errorCodigo}
            />
            <Boton type="submit" bloque>
              Confirmar
            </Boton>
          </form>
        ) : null}

        {fase.fase === 'listo' ? (
          <>
            <Mensaje tipo="exito" titulo="Tu correo quedó confirmado">
              Desde ahora ingresas con tu correo nuevo y la misma contraseña. Si tenías una sesión abierta, sigue abierta.
            </Mensaje>
            <BotonEnlace to={destino} bloque>
              {autenticado ? 'Ir a mi perfil' : 'Ir al acceso institucional'}
            </BotonEnlace>
          </>
        ) : null}

        {fase.fase === 'enlace' ? (
          <>
            <Mensaje
              tipo="error"
              titulo={
                fase.motivo === 'usado'
                  ? 'Este enlace ya se usó o fue reemplazado'
                  : fase.motivo === 'vencido'
                    ? 'Este enlace venció'
                    : 'El enlace o el código no es válido'
              }
            >
              Tu correo no cambió. Para pedir otro enlace, entra a tu perfil y vuelve a solicitar el cambio de correo.
            </Mensaje>
            <BotonEnlace to={destino} variante="secundario" bloque>
              {autenticado ? 'Ir a mi perfil' : 'Ir al acceso institucional'}
            </BotonEnlace>
          </>
        ) : null}

        {fase.fase === 'ocupado' ? (
          <>
            <Mensaje tipo="error" titulo="Este correo ya no está disponible">
              Otra cuenta ya usa esa dirección, así que tu correo no cambió. Pide el cambio con otra dirección desde tu perfil.
            </Mensaje>
            <BotonEnlace to={destino} variante="secundario" bloque>
              {autenticado ? 'Ir a mi perfil' : 'Ir al acceso institucional'}
            </BotonEnlace>
          </>
        ) : null}

        {fase.fase === 'conexion' ? <FalloDeConexion tipo={fase.causa} onReintentar={() => void confirmar()} /> : null}

        {fase.fase === 'espera' ? (
          <Mensaje tipo="aviso" titulo="Demasiados intentos">
            {fase.segundos ? `Espera ${fase.segundos} segundos` : 'Espera unos minutos'} antes de volver a intentarlo. No reintentaremos por ti.
          </Mensaje>
        ) : null}
      </section>
    </Estructura>
  );
}
