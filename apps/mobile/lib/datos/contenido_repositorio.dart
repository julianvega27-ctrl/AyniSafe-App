import 'cliente_http.dart';

/// Contenido público de AyniSafe (`GET /publico/contenido`). Cada sección declara si está
/// aprobada; una sección pendiente no lleva texto y la app dice que aún no está disponible.
class ContenidoPublico {
  const ContenidoPublico({
    required this.version,
    required this.appAprobada,
    required this.finalidad,
    required this.funcionamiento,
    required this.desarrolladoresAprobados,
    required this.desarrolladores,
    required this.privacidadAprobada,
    required this.privacidad,
    required this.contactosAprobados,
    required this.contactos,
    this.pasos = const [],
    this.destinatario,
    this.mapa,
    this.importante = const [],
    this.enlacePrivacidad,
    this.enlaceDesarrolladores,
  });

  final int version;
  final bool appAprobada;
  final String? finalidad;
  final String? funcionamiento;
  final bool desarrolladoresAprobados;
  final List<PersonaDesarrolladora> desarrolladores;
  final bool privacidadAprobada;
  final List<SeccionPrivacidad> privacidad;
  final bool contactosAprobados;
  final List<ContactoEmergencia> contactos;

  /// Contenido estructurado de «Conoce AyniSafe» (versión 9). Todos opcionales: con un cliente o un
  /// contenido anteriores la app usa `finalidad` y `funcionamiento`.
  final List<PasoApp> pasos;
  final String? destinatario;
  final String? mapa;
  final List<String> importante;
  final String? enlacePrivacidad;
  final String? enlaceDesarrolladores;

  /// Hay estructura completa y aprobada para las tarjetas nuevas.
  bool get appEstructurada =>
      appAprobada &&
      finalidad != null &&
      pasos.isNotEmpty &&
      destinatario != null &&
      mapa != null &&
      importante.isNotEmpty;

  static ContenidoPublico? desdeJson(Object? json) {
    if (json is! Map<String, dynamic>) return null;
    final version = json['version'];
    final app = json['app'];
    final dev = json['desarrolladores'];
    final priv = json['privacidad'];
    final con = json['contactos'];
    if (version is! int ||
        app is! Map<String, dynamic> ||
        dev is! Map<String, dynamic> ||
        priv is! Map<String, dynamic> ||
        con is! Map<String, dynamic>) {
      return null;
    }
    List<T> lista<T>(Object? origen, T? Function(Object?) convertir) {
      if (origen is! List) return const [];
      return [
        for (final e in origen)
          if (convertir(e) case final T v) v,
      ];
    }

    final finalidad = app['finalidad'];
    final funcionamiento = app['funcionamiento'];
    final enlaces = app['enlaces'];
    return ContenidoPublico(
      version: version,
      appAprobada: app['estado'] == 'aprobado',
      finalidad: finalidad is String ? finalidad : null,
      funcionamiento: funcionamiento is String ? funcionamiento : null,
      desarrolladoresAprobados: dev['estado'] == 'aprobado',
      desarrolladores: lista(dev['personas'], PersonaDesarrolladora.desdeJson),
      privacidadAprobada: priv['estado'] == 'aprobado',
      privacidad: lista(priv['secciones'], SeccionPrivacidad.desdeJson),
      contactosAprobados: con['estado'] == 'aprobado',
      contactos: lista(con['items'], ContactoEmergencia.desdeJson),
      pasos: lista(app['pasos'], PasoApp.desdeJson),
      destinatario: app['destinatario'] is String
          ? app['destinatario'] as String
          : null,
      mapa: app['mapa'] is String ? app['mapa'] as String : null,
      importante: lista(
        app['importante'],
        (e) => e is String && e.isNotEmpty ? e : null,
      ),
      enlacePrivacidad:
          enlaces is Map<String, dynamic> && enlaces['privacidad'] is String
          ? enlaces['privacidad'] as String
          : null,
      enlaceDesarrolladores:
          enlaces is Map<String, dynamic> &&
              enlaces['desarrolladores'] is String
          ? enlaces['desarrolladores'] as String
          : null,
    );
  }
}

class PasoApp {
  const PasoApp({required this.titulo, required this.texto});
  final String titulo;
  final String texto;

  static PasoApp? desdeJson(Object? json) {
    if (json is Map<String, dynamic> &&
        json['titulo'] is String &&
        json['texto'] is String) {
      return PasoApp(
        titulo: json['titulo'] as String,
        texto: json['texto'] as String,
      );
    }
    return null;
  }
}

class PersonaDesarrolladora {
  const PersonaDesarrolladora({required this.nombre, required this.rol});
  final String nombre;
  final String rol;

  static PersonaDesarrolladora? desdeJson(Object? json) {
    if (json is Map<String, dynamic> &&
        json['nombre'] is String &&
        json['rol'] is String) {
      return PersonaDesarrolladora(
        nombre: json['nombre'] as String,
        rol: json['rol'] as String,
      );
    }
    return null;
  }
}

class SeccionPrivacidad {
  const SeccionPrivacidad({required this.titulo, required this.texto});
  final String titulo;
  final String texto;

  static SeccionPrivacidad? desdeJson(Object? json) {
    if (json is Map<String, dynamic> &&
        json['titulo'] is String &&
        json['texto'] is String) {
      return SeccionPrivacidad(
        titulo: json['titulo'] as String,
        texto: json['texto'] as String,
      );
    }
    return null;
  }
}

/// Contacto aprobado: se publica solo con institución, número, cobertura, fuente y fecha de
/// verificación.
class ContactoEmergencia {
  const ContactoEmergencia({
    required this.institucion,
    required this.numero,
    required this.cobertura,
    required this.fuente,
    required this.verificadoAt,
    String? nombre,
    this.distritoId,
  }) : nombre = nombre ?? institucion;

  final String institucion;
  final String numero;
  final String cobertura;
  final String fuente;
  final String verificadoAt;

  /// Nombre visible del contacto (consolidación 11), p. ej. «Central PNP». Sin él, la institución.
  final String nombre;

  /// Distrito de cobertura; null = todo el piloto.
  final String? distritoId;

  static ContactoEmergencia? desdeJson(Object? json) {
    if (json is! Map<String, dynamic>) return null;
    final campos = [
      json['institucion'],
      json['numero'],
      json['cobertura'],
      json['fuente'],
      json['verificadoAt'],
    ];
    if (campos.any((c) => c is! String)) return null;
    return ContactoEmergencia(
      institucion: campos[0]! as String,
      numero: campos[1]! as String,
      cobertura: campos[2]! as String,
      fuente: campos[3]! as String,
      verificadoAt: campos[4]! as String,
      nombre: json['nombre'] is String ? json['nombre'] as String : null,
      distritoId: json['distritoId'] is String ? json['distritoId'] as String : null,
    );
  }
}

/// Resultado de pedir el contenido público.
sealed class ResultadoContenido {
  const ResultadoContenido();
}

final class ContenidoDisponible extends ResultadoContenido {
  const ContenidoDisponible(this.contenido, {this.desactualizado = false});
  final ContenidoPublico contenido;

  /// `true` si no se pudo actualizar y se muestra la última versión recibida en esta ejecución.
  final bool desactualizado;
}

final class ContenidoSinConexion extends ResultadoContenido {
  const ContenidoSinConexion();
}

final class ContenidoNoDisponible extends ResultadoContenido {
  const ContenidoNoDisponible();
}

/// Repositorio del contenido público. Sin sesión, sin reintentos automáticos. Conserva solo en
/// memoria la última respuesta recibida (no hay caché en disco en esta entrega).
class ContenidoRepositorio {
  ContenidoRepositorio(this._http);

  final ClienteHttp _http;
  ContenidoPublico? _ultimo;
  Future<ResultadoContenido>? _enCurso;

  /// Llamadas simultáneas comparten una sola solicitud.
  Future<ResultadoContenido> obtener() =>
      _enCurso ??= _obtener().whenComplete(() => _enCurso = null);

  Future<ResultadoContenido> _obtener() async {
    final RespuestaApi r;
    try {
      r = await _http.enviar('GET', '/publico/contenido');
    } on Exception {
      return _respaldo(const ContenidoSinConexion());
    }
    if (r.estado == 200) {
      final contenido = ContenidoPublico.desdeJson(r.cuerpo);
      if (contenido != null) {
        _ultimo = contenido;
        return ContenidoDisponible(contenido);
      }
    }
    return _respaldo(const ContenidoNoDisponible());
  }

  ResultadoContenido _respaldo(ResultadoContenido fallo) {
    final ultimo = _ultimo;
    return ultimo == null
        ? fallo
        : ContenidoDisponible(ultimo, desactualizado: true);
  }
}
