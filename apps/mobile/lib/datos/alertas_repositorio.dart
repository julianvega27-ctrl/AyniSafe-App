import 'cliente_http.dart';
import 'incidentes_repositorio.dart'
    show
        Consulta,
        ConsultaNoDisponible,
        ConsultaNoEncontrada,
        ConsultaObtenida,
        ConsultaSesionInvalida,
        ConsultaSinConexion;

/// Avisos por usuario y alertas preventivas (P8, `alertas/avisos` y `alertas/alertas-preventivas`).
/// Nunca registra cuerpos, coordenadas ni tokens.

/// Aviso del ciudadano. El preventivo lleva el distrito (abre el mapa); el de autor, su referencia.
class Aviso {
  const Aviso({
    required this.id,
    required this.tipo,
    required this.titulo,
    required this.mensaje,
    required this.creadoEn,
    required this.leido,
    this.referencia,
    this.distritoId,
  });

  final String id;
  final String tipo;
  final String titulo;
  final String mensaje;
  final DateTime creadoEn;
  final bool leido;
  final String? referencia;
  final String? distritoId;

  bool get esPreventivo => tipo == 'PREVENTIVA';

  Aviso marcadoLeido() => Aviso(
    id: id,
    tipo: tipo,
    titulo: titulo,
    mensaje: mensaje,
    creadoEn: creadoEn,
    leido: true,
    referencia: referencia,
    distritoId: distritoId,
  );

  static Aviso? desdeJson(Object? json) {
    if (json is! Map<String, dynamic>) return null;
    final id = json['id'];
    final tipo = json['tipo'];
    final titulo = json['titulo'];
    final mensaje = json['mensaje'];
    final leido = json['leido'];
    final creado = DateTime.tryParse('${json['creadoEn']}');
    if (id is! String ||
        tipo is! String ||
        titulo is! String ||
        mensaje is! String ||
        leido is! bool ||
        creado == null) {
      return null;
    }
    final referencia = json['referencia'];
    final distrito = json['distritoId'];
    return Aviso(
      id: id,
      tipo: tipo,
      titulo: titulo,
      mensaje: mensaje,
      creadoEn: creado,
      leido: leido,
      referencia: referencia is String ? referencia : null,
      distritoId: distrito is String ? distrito : null,
    );
  }
}

/// Última ubicación compartida para cercanía: solo instantes, nunca coordenadas.
class UbicacionCompartida {
  const UbicacionCompartida({
    required this.actualizadaEn,
    required this.venceEn,
    required this.vigente,
  });
  final DateTime actualizadaEn;
  final DateTime venceEn;
  final bool vigente;
}

/// Preferencias de alertas del ciudadano.
class PreferenciasAlertas {
  const PreferenciasAlertas({
    required this.preventivasActivas,
    required this.distritos,
    required this.categorias,
    required this.cercaniaActiva,
    required this.seguimientoActivo,
    this.ubicacion,
  });

  final bool preventivasActivas;
  final Set<String> distritos;
  final Set<String> categorias;
  final bool cercaniaActiva;
  final bool seguimientoActivo;
  final UbicacionCompartida? ubicacion;

  PreferenciasAlertas copiar({
    bool? preventivasActivas,
    Set<String>? distritos,
    Set<String>? categorias,
    bool? cercaniaActiva,
    bool? seguimientoActivo,
  }) => PreferenciasAlertas(
    preventivasActivas: preventivasActivas ?? this.preventivasActivas,
    distritos: distritos ?? this.distritos,
    categorias: categorias ?? this.categorias,
    cercaniaActiva: cercaniaActiva ?? this.cercaniaActiva,
    seguimientoActivo: seguimientoActivo ?? this.seguimientoActivo,
    ubicacion: ubicacion,
  );

  Map<String, Object?> aJson() => {
    'preventivasActivas': preventivasActivas,
    'distritos': distritos.toList()..sort(),
    'categorias': categorias.toList()..sort(),
    'cercaniaActiva': cercaniaActiva,
    'seguimientoActivo': seguimientoActivo,
  };

  static PreferenciasAlertas? desdeJson(Map<String, dynamic> json) {
    final pa = json['preventivasActivas'];
    final ca = json['cercaniaActiva'];
    final sa = json['seguimientoActivo'];
    final d = json['distritos'];
    final c = json['categorias'];
    if (pa is! bool || ca is! bool || sa is! bool || d is! List || c is! List) {
      return null;
    }
    UbicacionCompartida? ubicacion;
    final u = json['ubicacion'];
    if (u is Map<String, dynamic>) {
      final act = DateTime.tryParse('${u['actualizadaEn']}');
      final vence = DateTime.tryParse('${u['venceEn']}');
      final vigente = u['vigente'];
      if (act != null && vence != null && vigente is bool) {
        ubicacion = UbicacionCompartida(
          actualizadaEn: act,
          venceEn: vence,
          vigente: vigente,
        );
      }
    }
    return PreferenciasAlertas(
      preventivasActivas: pa,
      distritos: d.whereType<String>().toSet(),
      categorias: c.whereType<String>().toSet(),
      cercaniaActiva: ca,
      seguimientoActivo: sa,
      ubicacion: ubicacion,
    );
  }
}

/// Resultado de guardar: aceptado, rechazado por validación o fallo de transporte.
sealed class Guardado<T> {
  const Guardado();
}

final class GuardadoOk<T> extends Guardado<T> {
  const GuardadoOk(this.valor);
  final T valor;
}

final class GuardadoInvalido<T> extends Guardado<T> {
  const GuardadoInvalido();
}

final class GuardadoFallido<T> extends Guardado<T> {
  const GuardadoFallido(this.consulta);
  final Consulta<T> consulta;
}

class AlertasRepositorio {
  AlertasRepositorio(this._http);

  final ClienteHttp _http;

  Future<RespuestaApi?> _enviar(
    String metodo,
    String ruta,
    String token, {
    Map<String, Object?>? cuerpo,
  }) async {
    try {
      return await _http.enviar(metodo, ruta, token: token, cuerpo: cuerpo);
    } on Exception {
      return null;
    }
  }

  Consulta<T> _fallo<T>(RespuestaApi? r) => switch (r?.estado) {
    null => const ConsultaSinConexion(),
    401 => const ConsultaSesionInvalida(),
    404 => const ConsultaNoEncontrada(),
    _ => const ConsultaNoDisponible(),
  };

  Future<Consulta<List<Aviso>>> avisos(
    String token, {
    bool noLeidos = false,
  }) async {
    final r = await _enviar('GET', '/avisos?noLeidos=$noLeidos', token);
    if (r == null || r.estado != 200) return _fallo(r);
    final datos = r.cuerpo?['datos'];
    if (datos is! List) return const ConsultaNoDisponible();
    return ConsultaObtenida([for (final d in datos) ?Aviso.desdeJson(d)]);
  }

  Future<Consulta<int>> contador(String token) async {
    final r = await _enviar('GET', '/avisos/contador', token);
    if (r == null || r.estado != 200) return _fallo(r);
    final n = r.cuerpo?['noLeidos'];
    return n is int ? ConsultaObtenida(n) : const ConsultaNoDisponible();
  }

  /// Idempotente; un aviso ajeno o vencido es 404.
  Future<Consulta<void>> marcarLeido(String token, String id) async {
    final r = await _enviar(
      'POST',
      '/avisos/${Uri.encodeComponent(id)}/lectura',
      token,
    );
    return r != null && r.estado == 204
        ? const ConsultaObtenida(null)
        : _fallo(r);
  }

  Future<Consulta<void>> marcarTodos(String token) async {
    final r = await _enviar('POST', '/avisos/lectura', token);
    return r != null && r.estado == 200
        ? const ConsultaObtenida(null)
        : _fallo(r);
  }

  Future<Consulta<PreferenciasAlertas>> preferencias(String token) async {
    final r = await _enviar('GET', '/ciudadano/alertas/preferencias', token);
    return _preferencias(r);
  }

  Future<Guardado<PreferenciasAlertas>> guardarPreferencias(
    String token,
    PreferenciasAlertas p,
  ) async {
    final r = await _enviar(
      'PUT',
      '/ciudadano/alertas/preferencias',
      token,
      cuerpo: p.aJson(),
    );
    if (r?.estado == 422) return const GuardadoInvalido();
    final c = _preferencias(r);
    return c is ConsultaObtenida<PreferenciasAlertas>
        ? GuardadoOk(c.valor)
        : GuardadoFallido(c);
  }

  /// Envía una sola lectura, por acción expresa del ciudadano. Vale 24 horas.
  Future<Guardado<PreferenciasAlertas>> compartirUbicacion(
    String token,
    double latitud,
    double longitud,
  ) async {
    final r = await _enviar(
      'PUT',
      '/ciudadano/alertas/ubicacion',
      token,
      cuerpo: {'latitud': latitud, 'longitud': longitud},
    );
    if (r?.estado == 422) return const GuardadoInvalido();
    final c = _preferencias(r);
    return c is ConsultaObtenida<PreferenciasAlertas>
        ? GuardadoOk(c.valor)
        : GuardadoFallido(c);
  }

  Future<Consulta<void>> borrarUbicacion(String token) async {
    final r = await _enviar('DELETE', '/ciudadano/alertas/ubicacion', token);
    return r != null && r.estado == 204
        ? const ConsultaObtenida(null)
        : _fallo(r);
  }

  /// Registra el token push de este dispositivo (grupo C). Sin efecto si falla: los avisos siguen en la app.
  Future<bool> registrarDispositivo(
    String token,
    String tokenPush,
    String plataforma,
  ) async {
    final r = await _enviar(
      'POST',
      '/dispositivos',
      token,
      cuerpo: {'token': tokenPush, 'plataforma': plataforma},
    );
    return r?.estado == 204;
  }

  Future<bool> retirarDispositivo(String token, String tokenPush) async {
    final r = await _enviar(
      'DELETE',
      '/dispositivos',
      token,
      cuerpo: {'token': tokenPush},
    );
    return r?.estado == 204;
  }

  Consulta<PreferenciasAlertas> _preferencias(RespuestaApi? r) {
    if (r == null || r.estado != 200 || r.cuerpo == null) return _fallo(r);
    final p = PreferenciasAlertas.desdeJson(r.cuerpo!);
    return p == null ? const ConsultaNoDisponible() : ConsultaObtenida(p);
  }
}
