import 'package:flutter/foundation.dart';

import '../datos/consultas_guardadas.dart';
import '../datos/incidentes_repositorio.dart';
import '../datos/selector_fotos.dart';
import '../datos/ubicacion.dart';
import 'aviso.dart';
import '../datos/evaluacion.dart';

export '../datos/evaluacion.dart' show CantidadHeridos, Respuesta, SignosVida;

/// Categorías que preguntan por heridos y por atención médica (RF57, documento 09 §5). Deben
/// coincidir con el contrato de la API. Emergencia médica pregunta heridos desde P5.1.
const Set<String> categoriasConHeridos = categoriasConEvaluacion;
const Set<String> categoriasConAtencionMedica = {'accidente-transito'};

const int descripcionMinima = 5;
const int descripcionMaxima = 1000;
final RegExp _telefonoValido = RegExp(r'^\+?[0-9]{7,15}$');

enum ModoOcurrencia { ahora, antes }

/// Punto del incidente. `manual` si se eligió en el mapa; `precisionM` solo con GPS.
class PuntoReporte {
  const PuntoReporte({
    required this.latitud,
    required this.longitud,
    required this.manual,
    this.precisionM,
  });
  final double latitud;
  final double longitud;
  final bool manual;
  final double? precisionM;
}

/// Estado del envío.
sealed class EstadoEnvio {
  const EstadoEnvio();
}

final class EnvioEditando extends EstadoEnvio {
  const EnvioEditando();
}

final class EnvioEnCurso extends EstadoEnvio {
  const EnvioEnCurso();
}

final class EnvioListo extends EstadoEnvio {
  const EnvioListo(this.comprobante, {required this.codigoGuardado});
  final ComprobanteIncidente comprobante;

  /// Para el invitado: si el código quedó en el almacenamiento seguro del dispositivo.
  final bool codigoGuardado;
}

/// Estado del asistente de redacción (RF62). Ninguno bloquea el formulario ni el envío.
sealed class EstadoAsistente {
  const EstadoAsistente();
}

final class AsistenteInactivo extends EstadoAsistente {
  const AsistenteInactivo();
}

final class AsistentePidiendo extends EstadoAsistente {
  const AsistentePidiendo();
}

/// Sugerencia válida. `aplicada` tras pulsar «Aplicar»: la tarjeta sigue visible (con los contactos si
/// es un caso grave) para que el ciudadano la compare con lo que envía.
final class AsistenteConSugerencia extends EstadoAsistente {
  const AsistenteConSugerencia(this.sugerencia, {this.aplicada = false});
  final SugerenciaReporte sugerencia;
  final bool aplicada;
}

/// La API respondió sin sugerencia (`null` o `ASISTENTE_NO_DISPONIBLE`).
final class AsistenteSinSugerencia extends EstadoAsistente {
  const AsistenteSinSugerencia();
}

/// Sin red o tiempo agotado: el texto se conserva.
final class AsistenteSinConexion extends EstadoAsistente {
  const AsistenteSinConexion();
}

final class AsistenteLimite extends EstadoAsistente {
  const AsistenteLimite(this.texto);
  final String texto;
}

const int textoLibreMinimo = 5;
const int textoLibreMaximo = 1500;

const String textoAsistenteSinConexion =
    'No pudimos ordenar tu texto ahora. Completa el formulario; tu texto sigue aquí.';
const String textoAsistenteSinSugerencia =
    'Esta vez no hay sugerencia. Completa el formulario con tus palabras; tu texto sigue aquí.';
const String textoAsistenteDesactivado =
    'El asistente de redacción no está disponible en esta versión. Completa el formulario; lo que escribiste sigue en la descripción.';

/// Estado de una foto elegida (P5.2).
enum EstadoFoto { lista, subiendo, adjuntada, fallida, rechazada, noAdmitida }

/// Foto del formulario. Vive solo en memoria; `clave` se reutiliza en los reintentos de su carga.
class FotoReporte {
  FotoReporte({required this.bytes, required this.tipo, required this.clave});
  final Uint8List bytes;
  final String tipo;
  final String clave;
  EstadoFoto estado = EstadoFoto.lista;

  /// Explicación del estado (fallo, rechazo o plazo), con texto para la persona.
  String? mensaje;

  bool get terminada =>
      estado == EstadoFoto.adjuntada ||
      estado == EstadoFoto.rechazada ||
      estado == EstadoFoto.noAdmitida;
}

/// Formulario de reporte (P4.1). Conserva todo lo escrito ante cualquier error. Cada intento usa una
/// clave de idempotencia que se crea al enviar y se reutiliza en los reintentos del mismo contenido;
/// editar cualquier dato descarta la clave y el contenido congelado.
class ReporteControlador extends ChangeNotifier {
  ReporteControlador({
    required this._repositorio,
    required this._ubicacion,
    required this._guardadas,
    required this._obtenerToken,
    required this._nuevaClave,
    this.cuandoSesionInvalida,
    DateTime Function()? ahora,
    this._selector,
    PermisosCarga? permisos,
  }) : _ahora = ahora ?? DateTime.now,
       _permisos = permisos ?? PermisosCargaEnMemoria();

  final IncidentesRepositorio _repositorio;
  final UbicacionPuerto _ubicacion;
  final ConsultasGuardadas _guardadas;
  final String? Function() _obtenerToken;
  final String Function() _nuevaClave;
  final DateTime Function() _ahora;
  final VoidCallback? cuandoSesionInvalida;
  final SelectorFotos? _selector;
  final PermisosCarga _permisos;

  bool get esInvitado => _obtenerToken() == null;

  // --- Catálogo
  Consulta<List<CategoriaIncidente>>? categorias;

  Future<void> cargarCategorias() async {
    categorias = null;
    notifyListeners();
    categorias = await _repositorio.categorias();
    notifyListeners();
  }

  // --- Datos del formulario
  String? categoriaId;
  String descripcion = '';
  ModoOcurrencia modo = ModoOcurrencia.ahora;
  DateTime? instanteAntes;
  PuntoReporte? punto;

  /// Punto marcado en el mapa pendiente de confirmar.
  ({double latitud, double longitud})? candidato;
  Respuesta? heridos;
  Respuesta? atencionMedica;

  // Evaluación rápida para SAMU (P5.1). Se conserva al ocultar el bloque; solo se envía si aplica.
  CantidadHeridos? cantidad;
  SignosVida? signosVida;
  Respuesta? consciente;
  Respuesta? sangrado;
  String telefono = '';

  // --- Fotos (P5.2). No forman parte del cuerpo del registro: no cambian su clave.
  final List<FotoReporte> fotos = [];

  /// Aviso de la sección de fotos (permiso denegado, tamaño o formato).
  String? avisoFotos;
  bool get puedeAgregarFoto => fotos.length < maxFotos && _selector != null;
  bool get subiendoFotos => fotos.any((f) => f.estado == EstadoFoto.subiendo);

  bool get preguntaHeridos =>
      categoriaId != null && categoriasConHeridos.contains(categoriaId);
  bool get preguntaAtencion =>
      categoriaId != null && categoriasConAtencionMedica.contains(categoriaId);
  bool get esOtraEmergencia => categoriaId == 'otra-emergencia';

  /// El bloque «Evaluación rápida para SAMU» aparece si SAMU interviene con las respuestas actuales.
  bool get muestraEvaluacion =>
      preguntaHeridos && samuInterviene(categoriaId, heridos, atencionMedica);
  bool get muestraCantidad => muestraEvaluacion && heridos == Respuesta.si;

  // --- Asistente de redacción (RF62). El texto libre no forma parte del cuerpo del registro.
  String textoLibre = '';
  String? errorTextoLibre;
  EstadoAsistente asistente = const AsistenteInactivo();

  /// true tras un 503 `ASISTENTE_DESACTIVADO`: el recuadro se oculta mientras viva este formulario (con
  /// el shell, mientras la app siga abierta) y no se vuelve a pedir.
  bool asistenteDesactivado = false;

  /// Categoría de la última sugerencia aplicada; solo se envía para medir (EQ-22).
  String? get categoriaSugerida => _categoriaSugerida;
  String? _categoriaSugerida;

  /// Cambia cada vez que se aplica una sugerencia: la vista recrea el selector de categoría.
  int aplicaciones = 0;

  /// Identifica la solicitud en curso; una respuesta de otra (tardía) se descarta.
  int _pedido = 0;

  bool get muestraAsistente => !esInvitado && !asistenteDesactivado;

  void cambiarTextoLibre(String texto) {
    textoLibre = texto;
    if (errorTextoLibre != null) errorTextoLibre = null;
    notifyListeners();
  }

  /// Pide la sugerencia solo al pulsar «Ordenar mi reporte». El formulario sigue operable mientras espera.
  Future<void> pedirSugerencia() async {
    final token = _obtenerToken();
    if (token == null || asistenteDesactivado || asistente is AsistentePidiendo) return;
    final texto = textoLibre.trim();
    final largo = texto.runes.length;
    if (largo < textoLibreMinimo || largo > textoLibreMaximo) {
      errorTextoLibre = 'Escribe entre $textoLibreMinimo y $textoLibreMaximo caracteres para ordenar tu reporte.';
      notifyListeners();
      return;
    }
    errorTextoLibre = null;
    final pedido = ++_pedido;
    asistente = const AsistentePidiendo();
    notifyListeners();
    final r = await _repositorio.sugerir(texto, token);
    if (pedido != _pedido) return; // Se envió o se reinició el formulario mientras tanto.
    switch (r) {
      case SugerenciaObtenida(:final sugerencia):
        asistente = AsistenteConSugerencia(sugerencia);
      case SinSugerencia():
        asistente = const AsistenteSinSugerencia();
      case SugerenciaSinConexion():
        asistente = const AsistenteSinConexion();
      case SugerenciaLimite(:final segundos):
        asistente = AsistenteLimite(textoDeEspera(segundos, _ahora()));
      case SugerenciaSesionInvalida():
        asistente = const AsistenteInactivo();
        aviso = const Aviso(
          TipoAviso.error,
          'Tu sesión ya no es válida. Inicia sesión de nuevo; lo que escribiste se conserva mientras la app siga abierta.',
        );
        cuandoSesionInvalida?.call();
      case AsistenteDesactivado():
        asistente = const AsistenteInactivo();
        asistenteDesactivado = true;
        aviso = const Aviso(TipoAviso.info, textoAsistenteDesactivado);
        if (descripcion.trim().isEmpty) {
          _editar(() => descripcion = texto.runes.length > descripcionMaxima ? String.fromCharCodes(texto.runes.take(descripcionMaxima)) : texto);
        }
    }
    notifyListeners();
  }

  bool _sugerenciaDisponible(SugerenciaReporte s) => switch (categorias) {
    ConsultaObtenida(:final valor) => valor.any((c) => c.id == s.categoriaId),
    _ => false,
  };

  /// true si «Aplicar» reemplazaría algo escrito: otra descripción, otra categoría o respuestas que la
  /// categoría sugerida descartaría. La vista pide confirmación antes de aplicar.
  bool get aplicarNecesitaConfirmacion {
    final a = asistente;
    if (a is! AsistenteConSugerencia) return false;
    final s = a.sugerencia;
    final actual = descripcion.trim();
    if (actual.isNotEmpty && actual != s.descripcion.trim()) return true;
    if (categoriaId != null && categoriaId != s.categoriaId) return true;
    final conHeridos = categoriasConHeridos.contains(s.categoriaId);
    if (!conHeridos && (heridos != null || cantidad != null || signosVida != null || consciente != null || sangrado != null)) return true;
    if (!categoriasConAtencionMedica.contains(s.categoriaId) && atencionMedica != null) return true;
    return false;
  }

  /// Rellena solo la categoría y la descripción. No envía ni toca ubicación, fotos, preguntas ni teléfono
  /// (salvo las preguntas que la categoría nueva descarta, como al elegirla a mano).
  void aplicarSugerencia() {
    final a = asistente;
    if (a is! AsistenteConSugerencia || estado is! EnvioEditando) return;
    final s = a.sugerencia;
    if (_sugerenciaDisponible(s)) {
      elegirCategoria(s.categoriaId);
      _categoriaSugerida = s.categoriaId;
    }
    cambiarDescripcion(s.descripcion);
    errores = {...errores}..remove('descripcion');
    asistente = AsistenteConSugerencia(s, aplicada: true);
    aplicaciones++;
    notifyListeners();
  }

  /// Edita la descripción de la sugerencia mostrada antes de usarla. No toca el formulario.
  void editarSugerencia(String descripcionNueva) {
    final a = asistente;
    if (a is! AsistenteConSugerencia) return;
    final s = a.sugerencia;
    asistente = AsistenteConSugerencia(
      SugerenciaReporte(
        categoriaId: s.categoriaId,
        descripcion: descripcionNueva,
        peligroInmediato: s.peligroInmediato,
      ),
      aplicada: a.aplicada,
    );
    notifyListeners();
  }

  // --- Pasos del formulario (cambio ajustes-ui-ux-movil): paso 1 «Nuevo reporte» y paso 2
  // «Ubicación y evidencia». Todo lo escrito se conserva al ir y volver; el envío es del paso 2.
  int paso = 1;

  /// Campos que se validan y se muestran en el paso 1.
  static const Set<String> camposPaso1 = {
    'categoriaId',
    'descripcion',
    'ocurrencia',
    'heridos',
    'atencionMedica',
    'evaluacion',
  };

  bool _esDelPaso1(String campo) =>
      camposPaso1.contains(campo) || campo.startsWith('evaluacion');

  /// Valida el paso 1; con errores permanece en él, y sin ellos abre el paso 2.
  bool continuar() {
    final locales = _validar()..removeWhere((k, _) => !_esDelPaso1(k));
    if (locales.isNotEmpty) {
      errores = locales;
      aviso = const Aviso(
        TipoAviso.error,
        'Revisa los campos marcados. Lo que escribiste se conserva.',
      );
      notifyListeners();
      return false;
    }
    errores = const {};
    aviso = null;
    paso = 2;
    notifyListeners();
    return true;
  }

  void volverAlPaso1() {
    if (paso == 1 || estado is EnvioEnCurso) return;
    paso = 1;
    notifyListeners();
  }

  // --- Mensajes
  Map<String, String> errores = const {};
  Aviso? aviso;

  /// Mensaje del bloque de ubicación (permiso denegado, GPS apagado, punto requerido).
  String? avisoUbicacion;
  bool buscandoUbicacion = false;

  EstadoEnvio estado = const EnvioEditando();

  /// true tras un resultado incierto: el siguiente envío reutiliza la misma clave y contenido.
  bool get pendienteDeConfirmar => _clave != null;

  String? _clave;
  Map<String, Object?>? _cuerpoEnCurso;

  void _editar(void Function() cambio) {
    cambio();
    // Cualquier edición crea un contenido nuevo: el siguiente envío usará otra clave.
    _clave = null;
    _cuerpoEnCurso = null;
    notifyListeners();
  }

  void elegirCategoria(String? id) => _editar(() {
    if (id == categoriaId) return;
    categoriaId = id;
    errores = {...errores}..remove('categoriaId');
    // Las preguntas de otra categoría no se envían ni se conservan.
    if (!preguntaHeridos) {
      heridos = null;
      _limpiarEvaluacion();
    }
    if (!preguntaAtencion) atencionMedica = null;
  });

  void _limpiarEvaluacion() {
    cantidad = null;
    signosVida = null;
    consciente = null;
    sangrado = null;
  }

  void cambiarDescripcion(String texto) => _editar(() => descripcion = texto);
  void cambiarTelefono(String texto) => _editar(() => telefono = texto);
  void cambiarModo(ModoOcurrencia nuevo) => _editar(() => modo = nuevo);
  void cambiarInstanteAntes(DateTime instante) =>
      _editar(() => instanteAntes = instante);
  void responderHeridos(Respuesta? r) => _editar(() => heridos = r);
  void responderAtencion(Respuesta? r) => _editar(() => atencionMedica = r);
  void responderCantidad(CantidadHeridos? c) => _editar(() => cantidad = c);
  void responderSignosVida(SignosVida? s) => _editar(() => signosVida = s);
  void responderConsciente(Respuesta? r) => _editar(() => consciente = r);
  void responderSangrado(Respuesta? r) => _editar(() => sangrado = r);

  RespuestasEvaluacion get respuestasEvaluacion => RespuestasEvaluacion(
    heridos: heridos,
    atencionMedica: atencionMedica,
    cantidad: cantidad,
    signosVida: signosVida,
    consciente: consciente,
    sangrado: sangrado,
  );

  /// Pide una foto a la cámara o la galería y la valida localmente (formato y 5 MB).
  Future<void> agregarFoto(OrigenFoto origen) async {
    final selector = _selector;
    if (selector == null || !puedeAgregarFoto) return;
    avisoFotos = null;
    final r = await selector.elegir(origen);
    switch (r) {
      case FotoElegida(:final bytes):
        final tipo = tipoDeImagen(bytes);
        if (tipo == null) {
          avisoFotos = 'Esa imagen no es JPEG, PNG ni WebP. Elige otra o envía sin ella.';
        } else if (bytes.length > maxBytesFoto) {
          avisoFotos = 'La foto supera 5 MB incluso comprimida. Elige otra o envía sin ella.';
        } else if (fotos.length < maxFotos) {
          fotos.add(FotoReporte(bytes: bytes, tipo: tipo, clave: _nuevaClave()));
        }
      case SeleccionCancelada():
        break;
      case SeleccionDenegada():
        avisoFotos = origen == OrigenFoto.camara
            ? 'No diste permiso para usar la cámara. Puedes elegir de la galería o enviar sin fotos.'
            : 'No diste permiso para ver tus fotos. Puedes usar la cámara o enviar sin fotos.';
      case SeleccionFallida():
        avisoFotos = 'No pudimos preparar la foto. Inténtalo de nuevo o envía sin ella.';
    }
    notifyListeners();
  }

  void quitarFoto(int indice) {
    if (indice < 0 || indice >= fotos.length || estado is! EnvioEditando) return;
    fotos.removeAt(indice);
    avisoFotos = null;
    notifyListeners();
  }

  /// Sube las fotos pendientes o fallidas, una a una, con la clave de cada una.
  Future<void> _subirFotos(ComprobanteIncidente c) async {
    if (fotos.isEmpty) return;
    final token = _obtenerToken();
    PermisoCarga? permiso;
    if (token == null) {
      try {
        permiso = await _permisos.leer(c.referencia);
      } on PermisosCargaFallo {
        permiso = null;
      }
      permiso ??= c.permisoEvidencias;
    }
    for (final f in fotos) {
      if (f.estado != EstadoFoto.lista && f.estado != EstadoFoto.fallida) continue;
      if (token == null && (permiso == null || !_ahora().isBefore(permiso.venceEn))) {
        f.estado = EstadoFoto.noAdmitida;
        f.mensaje = 'Pasó el plazo para adjuntar fotos a este reporte. El reporte sigue registrado.';
        continue;
      }
      f.estado = EstadoFoto.subiendo;
      f.mensaje = null;
      notifyListeners();
      final r = await _repositorio.adjuntarFoto(
        referencia: c.referencia,
        bytes: f.bytes,
        tipo: f.tipo,
        claveIdempotencia: f.clave,
        token: token,
        permiso: token == null ? permiso!.valor : null,
      );
      switch (r) {
        case FotoAdjuntada():
          f.estado = EstadoFoto.adjuntada;
        case FotoRechazada(:final motivo):
          f.estado = EstadoFoto.rechazada;
          f.mensaje = switch (motivo) {
            MotivoRechazoFoto.grande => 'El servidor la rechazó porque supera 5 MB.',
            MotivoRechazoFoto.formato => 'El servidor no la reconoció como JPEG, PNG o WebP.',
            MotivoRechazoFoto.limite => 'El reporte ya tiene 3 fotos.',
          };
        case FotoNoAdmitida():
          f.estado = EstadoFoto.noAdmitida;
          f.mensaje = 'Ya no se pueden adjuntar fotos a este reporte. El reporte sigue registrado.';
        case FotoSesionInvalida():
          f.estado = EstadoFoto.fallida;
          f.mensaje = 'Tu sesión ya no es válida. Inicia sesión y reintenta.';
          cuandoSesionInvalida?.call();
        case FotoLimiteFrecuencia(:final segundos):
          f.estado = EstadoFoto.fallida;
          f.mensaje = textoDeEspera(segundos, _ahora());
        case FotoReintentable():
          f.estado = EstadoFoto.fallida;
          f.mensaje = 'No se pudo adjuntar por ahora. Puedes reintentar o continuar sin esta foto.';
      }
      notifyListeners();
    }
    await _olvidarPermisoSiTermino(c.referencia);
    notifyListeners();
  }

  /// Reintenta las fotos fallidas con su misma clave.
  Future<void> reintentarFotos() async {
    final e = estado;
    if (e is! EnvioListo || subiendoFotos) return;
    await _subirFotos(e.comprobante);
  }

  /// Continúa sin una foto fallida: deja de intentarlo y, si ya no queda ninguna, borra el permiso.
  Future<void> descartarFoto(int indice) async {
    final e = estado;
    if (e is! EnvioListo || indice < 0 || indice >= fotos.length) return;
    if (fotos[indice].estado != EstadoFoto.fallida) return;
    fotos.removeAt(indice);
    await _olvidarPermisoSiTermino(e.comprobante.referencia);
    notifyListeners();
  }

  Future<void> _olvidarPermisoSiTermino(String referencia) async {
    if (fotos.every((f) => f.terminada)) {
      try {
        await _permisos.olvidar(referencia);
      } on PermisosCargaFallo {
        // Sin almacenamiento seguro el permiso vence solo a las 24 h.
      }
    }
  }

  /// Pide el permiso solo ahora (al pulsar «Usar mi ubicación»).
  Future<void> usarMiUbicacion() async {
    if (buscandoUbicacion) return;
    buscandoUbicacion = true;
    avisoUbicacion = null;
    notifyListeners();
    final r = await _ubicacion.obtener();
    buscandoUbicacion = false;
    switch (r) {
      case UbicacionObtenida(:final punto):
        _editar(() {
          this.punto = PuntoReporte(
            latitud: punto.latitud,
            longitud: punto.longitud,
            manual: false,
            precisionM: punto.precisionM,
          );
          candidato = null;
          errores = {...errores}..remove('punto');
        });
        return;
      case UbicacionDenegada(:final permanente):
        avisoUbicacion = permanente
            ? 'El permiso de ubicación está bloqueado. Puedes activarlo en Ajustes o elegir el punto en el mapa.'
            : 'No diste permiso de ubicación. Elige el punto en el mapa: toca el lugar del incidente y confírmalo.';
      case UbicacionServicioApagado():
        avisoUbicacion = 'La ubicación del teléfono está apagada. Actívala o elige el punto en el mapa.';
      case UbicacionNoDisponible():
        avisoUbicacion = 'No pudimos obtener tu ubicación. Inténtalo de nuevo o elige el punto en el mapa.';
    }
    notifyListeners();
  }

  /// Marca un punto en el mapa; queda pendiente hasta confirmarlo.
  void marcarEnMapa(double latitud, double longitud) {
    candidato = (latitud: latitud, longitud: longitud);
    notifyListeners();
  }

  void confirmarPunto() {
    final c = candidato;
    if (c == null) return;
    _editar(() {
      punto = PuntoReporte(
        latitud: c.latitud,
        longitud: c.longitud,
        manual: true,
      );
      candidato = null;
      avisoUbicacion = null;
      errores = {...errores}..remove('punto');
    });
  }

  Map<String, String> _validar() {
    final e = <String, String>{};
    if (categoriaId == null) e['categoriaId'] = 'Elige una categoría.';
    final largo = descripcion.trim().runes.length;
    if (largo < descripcionMinima || largo > descripcionMaxima) {
      e['descripcion'] = esOtraEmergencia
          ? 'Explica qué otra emergencia está ocurriendo ($descripcionMinima a $descripcionMaxima caracteres).'
          : 'Describe el hecho en $descripcionMinima a $descripcionMaxima caracteres.';
    }
    if (punto == null) {
      e['punto'] = 'Falta el punto del incidente: usa tu ubicación o elígelo en el mapa y confírmalo.';
    }
    if (modo == ModoOcurrencia.antes) {
      final i = instanteAntes;
      final ahora = _ahora();
      if (i == null ||
          i.isAfter(ahora) ||
          i.isBefore(ahora.subtract(const Duration(days: 30)))) {
        e['ocurrencia'] = 'Indica una fecha y hora de los últimos 30 días.';
      }
    }
    if (esInvitado) {
      final limpio = telefono.trim().replaceAll(RegExp(r'[\s\-.()]'), '');
      if (!_telefonoValido.hasMatch(limpio)) {
        e['telefonoContacto'] =
            'Ingresa un teléfono de contacto de 7 a 15 dígitos.';
      }
    }
    return e;
  }

  Map<String, Object?> _cuerpo() {
    final p = punto!;
    final instante = modo == ModoOcurrencia.ahora ? _ahora() : instanteAntes!;
    final evaluacion = muestraEvaluacion
        ? respuestasEvaluacion.cuerpoEnvio()
        : null;
    return {
      'categoriaId': categoriaId,
      'descripcion': descripcion.trim(),
      'ocurrencia': {'modo': modo.name, 'instante': instanteIso(instante)},
      'punto': {
        'latitud': p.latitud,
        'longitud': p.longitud,
        'origen': p.manual ? 'manual' : 'gps',
        if (p.precisionM != null) 'precisionM': p.precisionM,
      },
      if (preguntaHeridos && heridos != null) 'heridos': heridos!.valor,
      if (preguntaAtencion && atencionMedica != null)
        'atencionMedica': atencionMedica!.valor,
      'evaluacion': ?evaluacion,
      if (esInvitado) 'telefonoContacto': telefono.trim(),
      if (!esInvitado && _categoriaSugerida != null)
        'categoriaSugerida': _categoriaSugerida,
    };
  }

  Future<void> enviar() async {
    if (estado is EnvioEnCurso) return;
    final locales = _validar();
    if (locales.isNotEmpty) {
      errores = locales;
      if (locales.keys.any(_esDelPaso1)) paso = 1;
      aviso = const Aviso(
        TipoAviso.error,
        'Revisa los campos marcados. Lo que escribiste se conserva.',
      );
      notifyListeners();
      return;
    }
    // Una sugerencia que llegue después del envío se descarta: se envía lo que hay en el formulario.
    if (asistente is AsistentePidiendo) {
      _pedido++;
      asistente = const AsistenteInactivo();
    }
    // La clave y el contenido se congelan en el primer intento y se reutilizan al reintentar.
    _clave ??= _nuevaClave();
    _cuerpoEnCurso ??= _cuerpo();
    errores = const {};
    aviso = null;
    estado = const EnvioEnCurso();
    notifyListeners();

    final r = await _repositorio.registrar(
      cuerpo: _cuerpoEnCurso!,
      claveIdempotencia: _clave!,
      token: _obtenerToken(),
    );
    switch (r) {
      case EnvioConfirmado(:final comprobante):
        var guardado = false;
        final codigo = comprobante.codigoSeguimiento;
        if (codigo != null) {
          try {
            await _guardadas.guardar(
              ConsultaGuardada(
                referencia: comprobante.referencia,
                codigo: codigo,
                guardadaEn: _ahora(),
              ),
            );
            guardado = true;
          } on ConsultasGuardadasFallo {
            guardado = false;
          }
        }
        _clave = null;
        _cuerpoEnCurso = null;
        // El permiso de carga se guarda solo si hay fotos por subir; nunca se muestra.
        final permiso = comprobante.permisoEvidencias;
        if (permiso != null && fotos.isNotEmpty) {
          try {
            await _permisos.guardar(comprobante.referencia, permiso);
          } on PermisosCargaFallo {
            // Las fotos se suben igual con el permiso en memoria.
          }
        }
        estado = EnvioListo(comprobante, codigoGuardado: guardado);
        notifyListeners();
        await _subirFotos(comprobante);
      case EnvioIncierto():
        estado = const EnvioEditando();
        aviso = const Aviso(
          TipoAviso.error,
          'No sabemos si tu reporte se registró porque falló la conexión. Pulsa «Reintentar envío»: no se duplicará.',
        );
      case EnvioCamposInvalidos(:final campos):
        estado = const EnvioEditando();
        errores = campos;
        if (campos.keys.any(_esDelPaso1)) paso = 1;
        aviso = const Aviso(
          TipoAviso.error,
          'Revisa los campos marcados. Lo que escribiste se conserva.',
        );
        _clave = null;
        _cuerpoEnCurso = null;
      case EnvioLimite(:final segundos):
        estado = const EnvioEditando();
        aviso = Aviso(TipoAviso.error, textoDeEspera(segundos, _ahora()));
      case EnvioSesionInvalida():
        estado = const EnvioEditando();
        aviso = const Aviso(
          TipoAviso.error,
          'Tu sesión ya no es válida. Inicia sesión de nuevo; lo que escribiste se conserva mientras la app siga abierta.',
        );
        cuandoSesionInvalida?.call();
      case EnvioConflicto():
        estado = const EnvioEditando();
        _clave = null;
        _cuerpoEnCurso = null;
        aviso = const Aviso(
          TipoAviso.error,
          'No se pudo enviar este contenido. Inténtalo de nuevo.',
        );
      case EnvioErrorInesperado(:final requestId):
        estado = const EnvioEditando();
        aviso = Aviso(TipoAviso.error, textoErrorInesperado(requestId));
    }
    notifyListeners();
  }

  /// Nuevo reporte tras ver el comprobante.
  void reiniciar() {
    paso = 1;
    categoriaId = null;
    descripcion = '';
    modo = ModoOcurrencia.ahora;
    instanteAntes = null;
    punto = null;
    candidato = null;
    heridos = null;
    atencionMedica = null;
    _limpiarEvaluacion();
    telefono = '';
    final anterior = estado;
    if (anterior is EnvioListo) {
      _permisos.olvidar(anterior.comprobante.referencia).catchError((_) {});
    }
    fotos.clear();
    avisoFotos = null;
    textoLibre = '';
    errorTextoLibre = null;
    asistente = const AsistenteInactivo();
    _categoriaSugerida = null;
    _pedido++;
    errores = const {};
    aviso = null;
    avisoUbicacion = null;
    estado = const EnvioEditando();
    _clave = null;
    _cuerpoEnCurso = null;
    notifyListeners();
  }
}

/// Instante en UTC con milisegundos (ISO 8601). `toIso8601String` de Dart agrega microsegundos, que la
/// API acepta, pero se truncan para que el contenido sea estable entre plataformas.
String instanteIso(DateTime instante) {
  final ms = DateTime.fromMillisecondsSinceEpoch(
    instante.millisecondsSinceEpoch,
    isUtc: true,
  );
  return ms.toIso8601String();
}
