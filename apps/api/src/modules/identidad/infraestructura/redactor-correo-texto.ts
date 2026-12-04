import type { RedactorCambioCorreo } from '../aplicacion/perfil-institucional.use-case';
import type { RedactorCorreo } from '../aplicacion/procesar-envios-correo.use-case';
import { VIGENCIA_TOKEN_MS, type PropositoToken } from '../dominio/token-cuenta';

/** Ruta de la pagina de respaldo y de los App Links para cada proposito. */
export const RUTA_ENLACE: Readonly<Record<PropositoToken, string>> = {
  recuperacion: '/cuenta/restablecer',
  activacion: '/cuenta/activar',
};

function vigenciaEnTexto(proposito: PropositoToken): string {
  const minutos = VIGENCIA_TOKEN_MS[proposito] / 60_000;
  return minutos >= 120 ? `${minutos / 60} horas` : `${minutos} minutos`;
}

/**
 * Redacta correos de texto plano, sin HTML ni seguimiento. El token viaja en el fragmento del
 * enlace (`#t=`), que no se envia al servidor ni queda en sus registros de acceso, y tambien como
 * codigo para pegarlo a mano si el enlace no abre la app.
 */
export class RedactorCorreoTextoPlano implements RedactorCorreo, RedactorCambioCorreo {
  /**
   * `urlBase` es el origen publico de la API, sin barra final (por ejemplo https://api.ejemplo.pe);
   * `urlBaseWeb`, el de la web. Un administrador u operador recibe un enlace de la web.
   */
  constructor(
    private readonly urlBase: string,
    private readonly urlBaseWeb: string,
  ) {}

  redactar(d: {
    tipo: PropositoToken;
    nombre: string;
    rol: string;
    token: string;
    expiresAt: Date;
  }): { asunto: string; texto: string } {
    if (d.tipo === 'activacion' && (d.rol === 'administrador' || d.rol === 'operador')) {
      return this.activacionInstitucional(d);
    }
    if (d.tipo === 'recuperacion' && d.rol === 'operador') return this.restablecimientoInstitucional(d);
    const enlace = `${this.urlBase}${RUTA_ENLACE[d.tipo]}#t=${d.token}`;
    const vigencia = vigenciaEnTexto(d.tipo);
    if (d.tipo === 'recuperacion') {
      return {
        asunto: 'Restablece tu contraseña de AyniSafe',
        texto: [
          `Hola, ${d.nombre}:`,
          '',
          'Recibimos una solicitud para restablecer la contraseña de tu cuenta de AyniSafe.',
          '',
          `Abre este enlace para elegir una contraseña nueva. Vale ${vigencia} y solo se puede usar una vez:`,
          enlace,
          '',
          'Si el enlace no abre la app, copia este código y pégalo en «Tengo un código», dentro de la pantalla de recuperación:',
          d.token,
          '',
          'Solo el enlace más reciente es válido. Si no pediste este cambio, ignora este mensaje: tu contraseña no cambiará.',
          '',
          'AyniSafe',
        ].join('\n'),
      };
    }
    return {
      asunto: 'Activa tu cuenta de AyniSafe',
      texto: [
        `Hola, ${d.nombre}:`,
        '',
        'Se creó una cuenta para ti en AyniSafe. Para activarla, elige tu contraseña desde este enlace. Vale ' +
          `${vigencia} y solo se puede usar una vez:`,
        enlace,
        '',
        'Si el enlace no se abre, copia este código y úsalo en la pantalla de activación:',
        d.token,
        '',
        'Solo el enlace más reciente es válido. Si no esperabas esta invitación, ignora este mensaje: nadie podrá entrar con tu correo sin activar la cuenta.',
        '',
        'AyniSafe',
      ].join('\n'),
    };
  }

  /** Enlace al correo NUEVO (cambio panel-web-cuenta-historial): abre la web y vale 24 horas. */
  enlaceCambioCorreo(d: { nombre: string; token: string; expiresAt: Date }): { asunto: string; texto: string } {
    const enlace = `${this.urlBaseWeb}/confirmar-correo#t=${d.token}`;
    return {
      asunto: 'Confirma tu correo nuevo de AyniSafe',
      texto: [
        `Hola, ${d.nombre}:`,
        '',
        'Pediste usar esta dirección como correo de tu cuenta institucional de AyniSafe. Para confirmarlo, abre este enlace. ' +
          'Vale 24 horas y solo se puede usar una vez:',
        enlace,
        '',
        'Si el enlace no se abre, copia este código y pégalo en la página de confirmación:',
        d.token,
        '',
        'Hasta que lo confirmes, tu correo actual sigue siendo el mismo. Si no pediste este cambio, ignora este mensaje.',
        '',
        'AyniSafe',
      ].join('\n'),
    };
  }

  /** Aviso al correo ANTERIOR: informa de la solicitud, sin la direccion nueva, enlace ni contraseña. */
  avisoCambioCorreo(d: { nombre: string }): { asunto: string; texto: string } {
    return {
      asunto: 'Se pidió cambiar el correo de tu cuenta de AyniSafe',
      texto: [
        `Hola, ${d.nombre}:`,
        '',
        'Se pidió cambiar el correo de tu cuenta institucional de AyniSafe. Tu correo actual no cambia hasta que se confirme ' +
          'el enlace enviado a la dirección nueva.',
        '',
        'Si no fuiste tú, cambia tu contraseña desde tu perfil y avisa a un administrador.',
        '',
        'AyniSafe',
      ].join('\n'),
    };
  }

  /** Restablecimiento de un operador, pedido por un administrador: enlace de la web, sin el motivo. */
  private restablecimientoInstitucional(d: { nombre: string; token: string }): { asunto: string; texto: string } {
    const enlace = `${this.urlBaseWeb}/restablecer#t=${d.token}`;
    return {
      asunto: 'Restablece la contraseña de tu cuenta institucional de AyniSafe',
      texto: [
        `Hola, ${d.nombre}:`,
        '',
        'Un administrador de AyniSafe te envió este enlace para que elijas una contraseña nueva. Abre la página web de ' +
          `AyniSafe. Vale ${vigenciaEnTexto('recuperacion')} y solo se puede usar una vez:`,
        enlace,
        '',
        'Si el enlace no se abre, copia este código y pégalo en la página para restablecer la contraseña:',
        d.token,
        '',
        'Tu contraseña actual sigue sirviendo hasta que uses el enlace; al cambiarla se cierran tus sesiones. ' +
          'Si no pediste este cambio, no uses el enlace y avisa a un administrador.',
        '',
        'AyniSafe',
      ].join('\n'),
    };
  }

  /** Activacion de administradores y operadores: enlace de la web, sin menciones a la app movil. */
  private activacionInstitucional(d: { nombre: string; token: string }): { asunto: string; texto: string } {
    const enlace = `${this.urlBaseWeb}/activar#t=${d.token}`;
    const vigencia = vigenciaEnTexto('activacion');
    return {
      asunto: 'Activa tu cuenta institucional de AyniSafe',
      texto: [
        `Hola, ${d.nombre}:`,
        '',
        'Se creó una cuenta institucional para ti en AyniSafe. Para activarla, elige tu contraseña desde este enlace, ' +
          `que abre la página web de AyniSafe. Vale ${vigencia} y solo se puede usar una vez:`,
        enlace,
        '',
        'Si el enlace no se abre, copia este código y pégalo en la página de activación:',
        d.token,
        '',
        'Solo el enlace más reciente es válido. Si no esperabas esta invitación, ignora este mensaje: nadie podrá entrar con tu correo sin activar la cuenta.',
        '',
        'AyniSafe',
      ].join('\n'),
    };
  }
}
