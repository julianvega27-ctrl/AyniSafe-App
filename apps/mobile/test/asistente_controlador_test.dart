import 'dart:async';

import 'package:ayni_safe/aplicacion/aviso.dart';
import 'package:ayni_safe/aplicacion/reporte_controlador.dart';
import 'package:ayni_safe/datos/consultas_guardadas.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;

import 'dobles.dart';
import 'reporte_pantalla_test.dart' show UbicacionFalsa, categoriasJson, comprobante;

/// Tarea 5.2 (asistente-redaccion-reporte): estado del asistente en `ReporteControlador`.
const String texto = 'me arrebataron el celular en la plaza hace un rato';
const Map<String, Object?> sugerenciaRobo = {
  'categoriaId': 'robo',
  'descripcion': 'Me arrebataron el celular en la plaza hace un rato.',
  'peligroInmediato': false,
};

class Banco {
  Banco({this.token = 'tok'}) {
    api.manejador = (req) async {
      final ruta = req.url.path;
      if (ruta.endsWith('/publico/categorias')) {
        return respuestaJson(200, {'categorias': categoriasJson});
      }
      if (ruta.endsWith('/incidentes/sugerencia')) return sugerir(req);
      return respuestaJson(201, comprobante());
    };
    controlador = ReporteControlador(
      repositorio: api.incidentes,
      ubicacion: UbicacionFalsa(),
      guardadas: ConsultasGuardadasEnMemoria(),
      obtenerToken: () => token,
      nuevaClave: () => 'clave-${++claves}',
      ahora: () => DateTime.utc(2026, 11, 26, 15),
      cuandoSesionInvalida: () => sesionesInvalidas++,
    );
  }

  final String? token;
  final ApiFalsa api = ApiFalsa();
  late final ReporteControlador controlador;
  int claves = 0;
  int sesionesInvalidas = 0;
  Future<http.Response> Function(http.Request) sugerir = (_) async =>
      respuestaJson(200, {'sugerencia': sugerenciaRobo});

  int get pedidos => api.contar('POST', '/incidentes/sugerencia');
  List<SolicitudRegistrada> get envios =>
      api.solicitudes.where((s) => s.ruta.endsWith('/incidentes')).toList();

  /// Formulario listo para enviar salvo categoría y descripción.
  Future<void> preparar() async {
    await controlador.cargarCategorias();
    controlador.marcarEnMapa(-13.16, -74.22);
    controlador.confirmarPunto();
  }

  Future<void> pedir([String t = texto]) async {
    controlador.cambiarTextoLibre(t);
    await controlador.pedirSugerencia();
  }
}

void main() {
  test('aplicar sobre un formulario vacío rellena solo categoría y descripción, sin enviar', () async {
    final b = Banco();
    await b.preparar();
    final c = b.controlador;
    expect(c.muestraAsistente, isTrue);
    await b.pedir();
    expect(c.asistente, isA<AsistenteConSugerencia>());
    expect(c.aplicarNecesitaConfirmacion, isFalse);
    c.aplicarSugerencia();
    expect(c.categoriaId, 'robo');
    expect(c.descripcion, sugerenciaRobo['descripcion']);
    expect(c.categoriaSugerida, 'robo');
    expect((c.asistente as AsistenteConSugerencia).aplicada, isTrue);
    expect(c.punto, isNotNull);
    expect(b.envios, isEmpty);
    // Solo el texto viajó al asistente; el texto libre no forma parte del registro.
    expect(b.api.solicitudes.firstWhere((s) => s.ruta.endsWith('/sugerencia')).json, {'texto': texto});
    await c.enviar();
    expect(b.envios.single.json!['categoriaSugerida'], 'robo');
    expect(b.envios.single.json!.containsKey('texto'), isFalse);
  });

  test('pide confirmación si reemplazaría una descripción distinta, otra categoría o respuestas que se descartan', () async {
    final b = Banco();
    await b.preparar();
    final c = b.controlador;
    await b.pedir();
    c.cambiarDescripcion('Otra cosa que escribí');
    expect(c.aplicarNecesitaConfirmacion, isTrue);
    c.cambiarDescripcion('');
    c.elegirCategoria('accidente-transito');
    expect(c.aplicarNecesitaConfirmacion, isTrue);
    c.responderHeridos(Respuesta.si);
    c.aplicarSugerencia();
    // Como al elegir la categoría a mano, las preguntas que dejan de aplicar se borran.
    expect(c.heridos, isNull);
    expect(c.categoriaId, 'robo');
  });

  test('si cambia la categoría después de aplicar, envía la suya y la sugerida', () async {
    final b = Banco();
    await b.preparar();
    final c = b.controlador;
    await b.pedir();
    c.aplicarSugerencia();
    c.elegirCategoria('pelea');
    c.cambiarDescripcion('Lo cuento a mi manera');
    await c.enviar();
    final cuerpo = b.envios.single.json!;
    expect(cuerpo['categoriaId'], 'pelea');
    expect(cuerpo['descripcion'], 'Lo cuento a mi manera');
    expect(cuerpo['categoriaSugerida'], 'robo');
  });

  test('sin aplicar, el envío no lleva categoriaSugerida', () async {
    final b = Banco();
    await b.preparar();
    final c = b.controlador;
    await b.pedir();
    c.elegirCategoria('robo');
    c.cambiarDescripcion('Me robaron el celular');
    await c.enviar();
    expect(b.envios.single.json!.containsKey('categoriaSugerida'), isFalse);
  });

  test('enviar mientras se espera: se envía el formulario y la sugerencia tardía se descarta', () async {
    final b = Banco();
    final respuesta = Completer<http.Response>();
    b.sugerir = (_) => respuesta.future;
    await b.preparar();
    final c = b.controlador;
    c.cambiarTextoLibre(texto);
    final pedido = c.pedirSugerencia();
    expect(c.asistente, isA<AsistentePidiendo>());
    c.elegirCategoria('pelea');
    c.cambiarDescripcion('Hay una pelea en la plaza');
    await c.enviar();
    expect(b.envios, hasLength(1));
    respuesta.complete(respuestaJson(200, {'sugerencia': sugerenciaRobo}));
    await pedido;
    expect(c.asistente, isA<AsistenteInactivo>());
    expect(c.categoriaSugerida, isNull);
    expect(b.envios.single.json!.containsKey('categoriaSugerida'), isFalse);
  });

  test('sin sugerencia, sin red, límite y texto corto conservan el texto y el formulario', () async {
    final b = Banco();
    await b.preparar();
    final c = b.controlador;
    c.cambiarDescripcion('Lo que ya escribí');
    b.sugerir = (_) async => respuestaJson(200, {'sugerencia': null});
    await b.pedir();
    expect(c.asistente, isA<AsistenteSinSugerencia>());
    b.sugerir = (_) async => respuestaJson(503, errorJson('ASISTENTE_NO_DISPONIBLE'));
    await b.pedir();
    expect(c.asistente, isA<AsistenteSinSugerencia>());
    b.sugerir = (_) async => throw http.ClientException('sin red');
    await b.pedir();
    expect(c.asistente, isA<AsistenteSinConexion>());
    expect(textoAsistenteSinConexion, 'No pudimos ordenar tu texto ahora. Completa el formulario; tu texto sigue aquí.');
    b.sugerir = (_) async => respuestaJson(429, errorJson('RATE_LIMITED'), cabeceras: {'retry-after': '120'});
    await b.pedir();
    expect(c.asistente, isA<AsistenteLimite>().having((l) => l.texto, 'texto', contains('2 minutos')));
    final antes = b.pedidos;
    await b.pedir('hola');
    expect(c.errorTextoLibre, isNotNull);
    expect(b.pedidos, antes);
    expect(c.textoLibre, 'hola');
    expect(c.descripcion, 'Lo que ya escribí');
    expect(c.categoriaSugerida, isNull);
  });

  test('desactivado: oculta el recuadro, pasa el texto a la descripción vacía y no vuelve a pedir', () async {
    final b = Banco()..sugerir = (_) async => respuestaJson(503, errorJson('ASISTENTE_DESACTIVADO'));
    await b.preparar();
    final c = b.controlador;
    await b.pedir();
    expect(c.asistenteDesactivado, isTrue);
    expect(c.muestraAsistente, isFalse);
    expect(c.descripcion, texto);
    expect(c.aviso?.tipo, TipoAviso.info);
    await b.pedir();
    expect(b.pedidos, 1);
    // «Hacer otro reporte» no reactiva el asistente.
    c.reiniciar();
    expect(c.muestraAsistente, isFalse);
  });

  test('desactivado con una descripción escrita: no la reemplaza', () async {
    final b = Banco()..sugerir = (_) async => respuestaJson(503, errorJson('ASISTENTE_DESACTIVADO'));
    await b.preparar();
    b.controlador.cambiarDescripcion('Mi descripción');
    await b.pedir();
    expect(b.controlador.descripcion, 'Mi descripción');
  });

  test('401: tratamiento de sesión inválida sin perder el texto', () async {
    final b = Banco()..sugerir = (_) async => respuestaJson(401, errorJson('UNAUTHENTICATED'));
    await b.preparar();
    await b.pedir();
    expect(b.sesionesInvalidas, 1);
    expect(b.controlador.aviso?.tipo, TipoAviso.error);
    expect(b.controlador.textoLibre, texto);
  });

  test('invitado: sin asistente, nunca pide sugerencia ni envía categoriaSugerida', () async {
    final b = Banco(token: null);
    await b.preparar();
    final c = b.controlador;
    expect(c.muestraAsistente, isFalse);
    await b.pedir();
    expect(b.pedidos, 0);
  });

  test('«Hacer otro reporte» olvida el texto, la sugerencia y la categoría sugerida', () async {
    final b = Banco();
    await b.preparar();
    final c = b.controlador;
    await b.pedir();
    c.aplicarSugerencia();
    await c.enviar();
    c.reiniciar();
    expect(c.textoLibre, isEmpty);
    expect(c.asistente, isA<AsistenteInactivo>());
    expect(c.categoriaSugerida, isNull);
    expect(c.muestraAsistente, isTrue);
  });
}
