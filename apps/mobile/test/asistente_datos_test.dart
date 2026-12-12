import 'dart:async';

import 'package:ayni_safe/datos/cliente_http.dart';
import 'package:ayni_safe/datos/incidentes_repositorio.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';

import 'dobles.dart';

/// Tarea 5.1 (asistente-redaccion-reporte): `IncidentesRepositorio.sugerir` traduce cada estado HTTP.
void main() {
  const sugerencia = {
    'categoriaId': 'robo',
    'descripcion': 'Me arrebataron el celular en la plaza.',
    'peligroInmediato': false,
  };

  test('200 con sugerencia: envía solo el texto con Bearer a /incidentes/sugerencia', () async {
    final api = ApiFalsa()..siempre(() => respuestaJson(200, {'sugerencia': sugerencia}));
    final r = await api.incidentes.sugerir('me robaron el celular', 'tok');
    expect(
      r,
      isA<SugerenciaObtenida>()
          .having((s) => s.sugerencia.categoriaId, 'categoría', 'robo')
          .having((s) => s.sugerencia.peligroInmediato, 'peligro', false),
    );
    final s = api.solicitudes.single;
    expect(s.metodo, 'POST');
    expect(s.ruta, endsWith('/incidentes/sugerencia'));
    expect(s.cabeceras['Authorization'], 'Bearer tok');
    expect(s.json, {'texto': 'me robaron el celular'});
  });

  test('200 con null o con una forma inesperada: sin sugerencia', () async {
    final api = ApiFalsa()..siempre(() => respuestaJson(200, {'sugerencia': null}));
    expect(await api.incidentes.sugerir('texto largo', 'tok'), isA<SinSugerencia>());
    api.siempre(() => respuestaJson(200, {'sugerencia': {'categoriaId': 'robo'}}));
    expect(await api.incidentes.sugerir('texto largo', 'tok'), isA<SinSugerencia>());
  });

  test('429 con Retry-After, 401 y los dos 503', () async {
    final api = ApiFalsa()
      ..siempre(() => respuestaJson(429, errorJson('RATE_LIMITED'), cabeceras: {'retry-after': '90'}));
    expect(
      await api.incidentes.sugerir('texto largo', 'tok'),
      isA<SugerenciaLimite>().having((l) => l.segundos, 'segundos', 90),
    );
    api.siempre(() => respuestaJson(401, errorJson('UNAUTHENTICATED')));
    expect(await api.incidentes.sugerir('texto largo', 'tok'), isA<SugerenciaSesionInvalida>());
    api.siempre(() => respuestaJson(503, errorJson('ASISTENTE_DESACTIVADO')));
    expect(await api.incidentes.sugerir('texto largo', 'tok'), isA<AsistenteDesactivado>());
    api.siempre(() => respuestaJson(503, errorJson('ASISTENTE_NO_DISPONIBLE')));
    expect(await api.incidentes.sugerir('texto largo', 'tok'), isA<SinSugerencia>());
    api.siempre(() => respuestaJson(500, null));
    expect(await api.incidentes.sugerir('texto largo', 'tok'), isA<SugerenciaSinConexion>());
  });

  test('sin red: sin conexión', () async {
    final api = ApiFalsa()..sinRed();
    expect(await api.incidentes.sugerir('texto largo', 'tok'), isA<SugerenciaSinConexion>());
  });

  // testWidgets da un reloj falso: `pump` avanza los temporizadores sin esperar de verdad.
  testWidgets('deja de esperar a los 12 s aunque el cliente HTTP permita más', (tester) async {
    final repositorio = IncidentesRepositorio(
      ClienteHttp(
        cliente: MockClient((_) => Completer<http.Response>().future),
        baseUrl: 'http://api.test',
        timeout: const Duration(seconds: 30),
      ),
    );
    ResultadoSugerencia? r;
    unawaited(repositorio.sugerir('texto largo', 'tok').then((v) => r = v));
    await tester.pump(const Duration(seconds: 11));
    expect(r, isNull);
    await tester.pump(const Duration(seconds: 2));
    expect(r, isA<SugerenciaSinConexion>());
    // El temporizador propio del cliente HTTP (30 s) vence después sin efecto.
    await tester.pump(const Duration(seconds: 20));
  });
}
