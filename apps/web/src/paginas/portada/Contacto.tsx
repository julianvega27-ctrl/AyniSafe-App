import { useRef, useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import { api } from '../../api/cliente';
import { Campo, CampoTextoLargo } from '../../componentes/Campo';
import { IconoSitio } from '../../componentes/iconosSitio';
import { Mensaje } from '../../componentes/Mensaje';
import { CORREO_CONTACTO, LUGAR_CONTACTO, TELEFONO_CONTACTO } from './datos';

type CampoFormulario = 'nombre' | 'correo' | 'mensaje';
type Errores = Partial<Record<CampoFormulario, string>>;
type Estado =
  | { readonly tipo: 'inicial' | 'enviando' | 'enviado' | 'red' | 'servicio' }
  | { readonly tipo: 'limite'; readonly minutos: number | null };

const ORDEN: readonly CampoFormulario[] = ['nombre', 'correo', 'mensaje'];
const VACIO = { nombre: '', correo: '', mensaje: '' };

/** Mismas reglas que la API (`consultas/contacto-publico`), para avisar antes de enviar. */
function validar(v: typeof VACIO): Errores {
  const e: Errores = {};
  if (v.nombre.trim().length < 2) e.nombre = 'Escribe tu nombre.';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.correo.trim())) e.correo = 'Escribe un correo válido, como nombre@dominio.com.';
  if (v.mensaje.trim().length < 10) e.mensaje = 'Escribe un mensaje de al menos 10 caracteres.';
  return e;
}

export function Contacto() {
  const [valores, setValores] = useState(VACIO);
  const [trampa, setTrampa] = useState('');
  const [errores, setErrores] = useState<Errores>({});
  const [estado, setEstado] = useState<Estado>({ tipo: 'inicial' });
  const formulario = useRef<HTMLFormElement>(null);

  const mostrarErrores = (e: Errores) => {
    setErrores(e);
    const primero = ORDEN.find((c) => e[c]);
    if (primero) formulario.current?.querySelector<HTMLElement>(`[name="${primero}"]`)?.focus();
  };
  const cambiar = (campo: CampoFormulario) => (ev: { target: { value: string } }) => {
    const valor = ev.target.value;
    setValores((v) => ({ ...v, [campo]: valor }));
    setErrores((e) => ({ ...e, [campo]: undefined }));
  };

  async function enviar(ev: FormEvent) {
    ev.preventDefault();
    if (estado.tipo === 'enviando') return;
    const locales = validar(valores);
    if (Object.keys(locales).length) {
      setEstado({ tipo: 'inicial' });
      mostrarErrores(locales);
      return;
    }
    setErrores({});
    setEstado({ tipo: 'enviando' });
    const r = await api.enviarContacto({ ...valores, ...(trampa ? { sitio: trampa } : {}) });
    if (r.tipo === 'ok') {
      setValores(VACIO);
      setEstado({ tipo: 'enviado' });
    } else if (r.tipo === 'error' && r.estado === 422) {
      setEstado({ tipo: 'inicial' });
      mostrarErrores(r.campos ?? {});
    } else if (r.tipo === 'error' && r.estado === 429) {
      setEstado({ tipo: 'limite', minutos: r.reintentarEn ? Math.ceil(r.reintentarEn / 60) : null });
    } else setEstado({ tipo: r.tipo === 'red' ? 'red' : 'servicio' });
  }

  const alternativa = (
    <>
      {' '}También puedes escribir a <a href={`mailto:${CORREO_CONTACTO}`}>{CORREO_CONTACTO}</a>.
    </>
  );

  return (
    <section id="contacto" className="sitio-contacto" aria-labelledby="titulo-contacto">
      <div className="sitio-contacto__paisaje" aria-hidden="true">
        <img src="/portada/10-paisaje-decorativo.webp" alt="" width={960} height={156} loading="lazy" />
      </div>
      <div className="sitio-ancho sitio-contacto__rejilla">
        <div className="sitio-contacto__intro">
          <h2 id="titulo-contacto">Contáctanos</h2>
          <p>¿Tienes consultas, sugerencias o deseas implementar AyniSafe en tu localidad? Escríbenos y te responderemos pronto.</p>
        </div>

        <form ref={formulario} className="sitio-formulario" onSubmit={enviar} noValidate aria-label="Formulario de contacto">
          <div className="sitio-formulario__par">
            <Campo etiqueta="Nombre completo" name="nombre" placeholder="Tu nombre" autoComplete="name" maxLength={100} value={valores.nombre} onChange={cambiar('nombre')} error={errores.nombre} />
            <Campo etiqueta="Correo electrónico" name="correo" type="email" placeholder="tu@correo.com" autoComplete="email" maxLength={254} value={valores.correo} onChange={cambiar('correo')} error={errores.correo} />
          </div>
          <CampoTextoLargo etiqueta="Mensaje" name="mensaje" placeholder="Cuéntanos en qué podemos ayudarte..." maxLength={2000} value={valores.mensaje} onChange={cambiar('mensaje')} error={errores.mensaje} />
          {/* Campo trampa contra envios automatizados: oculto para las personas. */}
          <div className="sitio-trampa" aria-hidden="true">
            <input name="sitio" tabIndex={-1} autoComplete="off" value={trampa} onChange={(e) => setTrampa(e.target.value)} />
          </div>
          <p className="sitio-formulario__privacidad">
            Usamos tus datos solo para responderte. Lee la <Link to="/privacidad">Política de privacidad</Link>.
          </p>
          <button type="submit" className="sitio-boton sitio-boton--verde sitio-boton--ancho" aria-busy={estado.tipo === 'enviando' || undefined} aria-disabled={estado.tipo === 'enviando' || undefined}>
            <IconoSitio nombre="enviar" />
            <span>{estado.tipo === 'enviando' ? 'Enviando…' : 'Enviar mensaje'}</span>
          </button>
          {estado.tipo === 'enviado' ? (
            <Mensaje tipo="exito" titulo="Mensaje enviado">Gracias por escribirnos. Te responderemos al correo que indicaste.</Mensaje>
          ) : null}
          {estado.tipo === 'limite' ? (
            <Mensaje tipo="aviso" titulo="Demasiados mensajes">
              {estado.minutos ? `Podrás volver a enviar en ${estado.minutos} min.` : 'Espera antes de volver a enviar.'}{alternativa}
            </Mensaje>
          ) : null}
          {estado.tipo === 'red' ? (
            <Mensaje tipo="error" titulo="Sin conexión">Tu mensaje no se envió. Revisa tu conexión e inténtalo de nuevo.{alternativa}</Mensaje>
          ) : null}
          {estado.tipo === 'servicio' ? (
            <Mensaje tipo="error" titulo="No pudimos enviar tu mensaje">El servicio no está disponible por ahora. Conservamos lo que escribiste.{alternativa}</Mensaje>
          ) : null}
        </form>

        <ul className="sitio-contacto__datos" aria-label="Datos de contacto">
          <li>
            <span className="sitio-contacto__icono"><IconoSitio nombre="correo" /></span>
            <a href={`mailto:${CORREO_CONTACTO}`}>{CORREO_CONTACTO}</a>
          </li>
          <li>
            <span className="sitio-contacto__icono"><IconoSitio nombre="telefono" /></span>
            <a href={`tel:${TELEFONO_CONTACTO.enlace}`}>{TELEFONO_CONTACTO.visible}</a>
          </li>
          <li>
            <span className="sitio-contacto__icono"><IconoSitio nombre="lugar" /></span>
            <span>{LUGAR_CONTACTO}</span>
          </li>
        </ul>
      </div>
    </section>
  );
}
