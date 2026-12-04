/** Mensaje de contacto de un visitante de la web publica (cambio portada-landing-descarga-apk). Puro. */
export interface MensajeContacto {
  readonly nombre: string;
  readonly correo: string;
  readonly mensaje: string;
}

export const LIMITES_CONTACTO = { nombreMin: 2, nombreMax: 100, correoMax: 254, mensajeMin: 10, mensajeMax: 2000 } as const;

export type ResultadoContacto =
  /** `trampa`: el campo oculto llego relleno (envio automatizado); se responde como recibido sin enviar. */
  | { readonly ok: true; readonly trampa: boolean; readonly mensaje: MensajeContacto }
  | { readonly ok: false; readonly campos: Readonly<Record<string, string>> };

const ADMITIDOS = ['nombre', 'correo', 'mensaje', 'sitio'];
const CORREO = /^[^\s@<>(),;:"\\]+@[^\s@<>(),;:"\\]+\.[^\s@<>(),;:"\\]+$/;
// Controles (incluidos saltos de linea) y separadores Unicode de linea: nada de esto va en nombre o correo.
const CONTROL = /[\u0000-\u001f\u007f\u0085\u2028\u2029]/;
// En el mensaje se admiten tabulacion y salto de linea.
const CONTROL_EN_TEXTO = /[\u0000-\u0008\u000b-\u001f\u007f]/;

export function validarContacto(entrada: unknown): ResultadoContacto {
  if (typeof entrada !== 'object' || entrada === null || Array.isArray(entrada)) {
    return { ok: false, campos: { cuerpo: 'Envía los datos del formulario.' } };
  }
  const o = entrada as Record<string, unknown>;
  const campos: Record<string, string> = {};
  for (const k of Object.keys(o)) if (!ADMITIDOS.includes(k)) campos[k] = 'Campo no admitido.';

  const L = LIMITES_CONTACTO;
  const nombre = typeof o.nombre === 'string' ? o.nombre.trim() : '';
  if (CONTROL.test(nombre) || nombre.length < L.nombreMin || nombre.length > L.nombreMax) {
    campos.nombre = `Escribe tu nombre, de ${L.nombreMin} a ${L.nombreMax} caracteres, en una sola línea.`;
  }
  const correo = typeof o.correo === 'string' ? o.correo.trim() : '';
  if (CONTROL.test(correo) || correo.length > L.correoMax || !CORREO.test(correo)) {
    campos.correo = 'Escribe un correo válido, como nombre@dominio.com.';
  }
  const mensaje = typeof o.mensaje === 'string' ? o.mensaje.replace(/\r\n?/g, '\n').trim() : '';
  if (CONTROL_EN_TEXTO.test(mensaje) || mensaje.length < L.mensajeMin || mensaje.length > L.mensajeMax) {
    campos.mensaje = `Escribe tu mensaje, de ${L.mensajeMin} a ${L.mensajeMax} caracteres.`;
  }
  if (o.sitio !== undefined && typeof o.sitio !== 'string') campos.sitio = 'Campo no admitido.';

  if (Object.keys(campos).length > 0) return { ok: false, campos };
  return { ok: true, trampa: typeof o.sitio === 'string' && o.sitio !== '', mensaje: { nombre, correo, mensaje } };
}

export const ASUNTO_CONTACTO = 'AyniSafe: mensaje desde la portada';

/** Texto plano del aviso. El correo del visitante va en el cuerpo, nunca en cabeceras. */
export function redactarAviso(m: MensajeContacto): string {
  return `Mensaje recibido desde el formulario de contacto de la web de AyniSafe.\n\nNombre: ${m.nombre}\nCorreo: ${m.correo}\n\nMensaje:\n${m.mensaje}\n`;
}
