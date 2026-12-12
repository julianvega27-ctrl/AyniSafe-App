import 'dart:convert';

import 'dart:async';

import 'package:ayni_safe/datos/almacenamiento_sesion.dart';
import 'package:ayni_safe/datos/push.dart';
import 'package:ayni_safe/datos/ubicacion.dart';
import 'package:ayni_safe/presentacion/pantallas/mapa_pantalla.dart';
import 'package:ayni_safe/presentacion/pantallas/seguimiento_pantallas.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;

import 'dobles.dart';

/// P8, tareas A4.4, B4 y C1 (app): pantallas Avisos y Alertas contra un servidor falso. No valida la API
/// real ni el push.

class UbicacionConcedida implements UbicacionPuerto {
  int llamadas = 0;
  @override
  Future<ResultadoUbicacion> obtener() async {
    llamadas += 1;
    return const UbicacionObtenida(PuntoUbicado(latitud: -13.16, longitud: -74.22, precisionM: 8));
  }
}

Map<String, Object?> aviso(String id, String tipo, {bool leido = false, String? referencia, String? distritoId}) => {
  'id': id,
  'tipo': tipo,
  'titulo': tipo == 'PREVENTIVA' ? 'Robo en Ayacucho' : 'Tu reporte cambió de estado',
  'mensaje': tipo == 'PREVENTIVA' ? 'Incidente verificado, ocurrido hace 2 h.' : 'INC-AAAAA-AAAA1 · Robo: En atención.',
  'creadoEn': ahoraFijo.subtract(const Duration(minutes: 30)).toIso8601String(),
  'leido': leido,
  'referencia': ?referencia,
  'distritoId': ?distritoId,
};

class PushDoble implements PushPuerto {
  final recibidosCtl = StreamController<String>.broadcast();
  final abiertosCtl = StreamController<String>.broadcast();
  int activaciones = 0;
  int desactivaciones = 0;
  @override
  Future<String?> activar() async {
    activaciones += 1;
    return 'token-fcm-de-prueba-0123456789';
  }

  @override
  Stream<String> get recibidos => recibidosCtl.stream;
  @override
  Stream<String> get abiertos => abiertosCtl.stream;
  @override
  Future<void> desactivar() async => desactivaciones += 1;
}

Future<({ApiFalsa api, ServidorPerfil servidor})> montar(
  WidgetTester tester, {
  bool conSesion = true,
  List<Map<String, Object?>> avisos = const [],
  UbicacionPuerto? ubicacion,
  Future<http.Response?> Function(http.Request req)? antes,
  PushPuerto? push,
}) async {
  final api = ApiFalsa();
  final servidor = ServidorPerfil()..avisos = [...avisos];
  api.manejador = (req) async {
    final propio = await antes?.call(req);
    if (propio != null) return propio;
    if (req.url.path.endsWith('/publico/contenido')) return respuestaJson(200, contenidoJson());
    return servidor.responder(req);
  };
  final almacen = AlmacenamientoEnMemoria(
    conSesion ? SesionGuardada(token: tokenSesionPrueba, expiresAt: ahoraFijo.add(const Duration(hours: 10))) : null,
  );
  final sesion = crearSesion(api, almacen);
  await sesion.restaurar();
  await tester.pumpWidget(appDePrueba(api, sesion, ubicacion: ubicacion, push: push));
  await tester.pumpAndSettle();
  addTearDown(sesion.dispose);
  return (api: api, servidor: servidor);
}

Future<void> abrirMenu(WidgetTester tester) async {
  await tester.tap(find.byTooltip('Open navigation menu'));
  await tester.pumpAndSettle();
}

Future<void> desdeMenu(WidgetTester tester, String titulo) async {
  await abrirMenu(tester);
  final f = find.widgetWithText(ListTile, titulo);
  await tester.ensureVisible(f);
  await tester.pumpAndSettle();
  await tester.tap(f);
  await tester.pumpAndSettle();
}

/// La pantalla Alertas es una lista perezosa: desplaza hasta construir el elemento buscado.
Future<void> verEnLista(WidgetTester tester, Finder f) async {
  await tester.scrollUntilVisible(f, 200, scrollable: find.byType(Scrollable).last);
  await tester.pumpAndSettle();
}

Future<void> tocar(WidgetTester tester, Finder f) async {
  await tester.ensureVisible(f);
  await tester.pumpAndSettle();
  await tester.tap(f);
  await tester.pumpAndSettle();
}

void main() {
  group('Avisos (A4)', () {
    testWidgets('el Drawer muestra el contador en texto; abrir un aviso de autor lo marca leído y abre el reporte', (tester) async {
      final m = await montar(tester, avisos: [aviso('a1', 'AUTOR_ESTADO', referencia: 'INC-AAAAA-AAAA1')]);
      expect(m.api.contar('GET', '/avisos/contador'), 1, reason: 'se consulta al abrir la app');
      await abrirMenu(tester);
      expect(find.byWidgetPredicate((w) => w is Semantics && w.properties.label == '1 aviso sin leer'), findsOneWidget);
      await tocar(tester, find.widgetWithText(ListTile, 'Avisos'));
      expect(find.text('Tu reporte cambió de estado'), findsOneWidget);
      expect(find.text('Sin leer'), findsOneWidget);
      expect(find.text('Todos (1)'), findsOneWidget);
      expect(find.text('Sin leer (1)'), findsOneWidget);
      expect(find.text('Hoy'), findsOneWidget);
      expect(find.text('Anteriores'), findsNothing);
      await tocar(tester, find.text('Tu reporte cambió de estado'));
      expect(m.api.contar('POST', '/avisos/a1/lectura'), 1);
      expect(find.byType(DetalleIncidentePantalla), findsOneWidget);
      expect(m.api.solicitudes.any((s) => s.ruta.endsWith('/ciudadano/incidentes/INC-AAAAA-AAAA1')), isTrue);
      expect(m.servidor.avisos.single['leido'], isTrue);
    });

    testWidgets('el aviso preventivo abre el mapa filtrado por su distrito', (tester) async {
      await montar(tester, avisos: [aviso('p1', 'PREVENTIVA', distritoId: 'DIS-01')]);
      await desdeMenu(tester, 'Avisos');
      await tocar(tester, find.text('Robo en Ayacucho'));
      final mapa = tester.widget<MapaPantalla>(find.byType(MapaPantalla));
      expect(mapa.distritoInicial, 'DIS-01');
    });

    testWidgets('sin avisos muestra el vacío; un fallo ofrece reintentar sin inventar el contador', (tester) async {
      var fallar = true;
      final m = await montar(
        tester,
        antes: (req) async => fallar && req.url.path.contains('/avisos') ? respuestaJson(503, null) : null,
      );
      await abrirMenu(tester);
      expect(find.byWidgetPredicate((w) => w is Semantics && (w.properties.label ?? '').contains('sin leer')), findsNothing);
      await tocar(tester, find.widgetWithText(ListTile, 'Avisos'));
      expect(find.text('No se pudieron cargar tus avisos.'), findsOneWidget);
      fallar = false;
      await tocar(tester, find.text('Reintentar'));
      expect(find.textContaining('No tienes avisos'), findsOneWidget);
      expect(m.api.contar('GET', '/avisos'), 2);
    });

    testWidgets('filtro Sin leer, grupos Hoy/Anteriores y marca con texto además del punto', (tester) async {
      final viejo = aviso('a2', 'AUTOR_VINCULO', leido: true)..['creadoEn'] = ahoraFijo.subtract(const Duration(days: 3)).toIso8601String();
      await montar(tester, avisos: [aviso('a1', 'AUTOR_ESTADO'), viejo]);
      await desdeMenu(tester, 'Avisos');
      expect(find.text('Hoy'), findsOneWidget);
      expect(find.text('Anteriores'), findsOneWidget);
      expect(find.text('Todos (2)'), findsOneWidget);
      expect(find.text('Sin leer (1)'), findsOneWidget);
      await tocar(tester, find.text('Sin leer (1)'));
      expect(find.text('Anteriores'), findsNothing);
      expect(find.text('Hoy'), findsOneWidget);
    });

    testWidgets('marcar todos como leídos', (tester) async {
      final m = await montar(tester, avisos: [aviso('a1', 'AUTOR_ESTADO'), aviso('a2', 'AUTOR_VINCULO')]);
      await desdeMenu(tester, 'Avisos');
      await tocar(tester, find.text('Marcar todo como leído'));
      expect(m.api.contar('POST', '/avisos/lectura'), 1);
      expect(find.text('Sin leer'), findsNothing);
      expect(find.text('Sin leer (0)'), findsOneWidget);
    });

    testWidgets('sin sesión el Drawer no ofrece Avisos', (tester) async {
      final m = await montar(tester, conSesion: false);
      await abrirMenu(tester);
      expect(find.widgetWithText(ListTile, 'Avisos'), findsNothing);
      expect(m.api.contar('GET', '/avisos/contador'), 0);
    });
  });

  group('Alertas (B4 y C1)', () {
    testWidgets('activar preventivas, elegir distrito y guardar envía el reemplazo completo', (tester) async {
      final m = await montar(tester);
      await desdeMenu(tester, 'Alertas');
      await tocar(tester, find.text('Recibir alertas preventivas'));
      await tocar(tester, find.widgetWithText(FilterChip, 'Ayacucho'));
      await verEnLista(tester, find.text('Guardar preferencias'));
      await tocar(tester, find.text('Guardar preferencias'));
      final put = m.api.solicitudes.lastWhere((s) => s.metodo == 'PUT' && s.ruta.endsWith('/ciudadano/alertas/preferencias'));
      expect(jsonDecode(put.cuerpo), {
        'preventivasActivas': true,
        'distritos': ['DIS-01'],
        'categorias': ['robo'],
        'cercaniaActiva': false,
        'seguimientoActivo': true,
      });
      await tester.drag(find.byType(ListView).last, const Offset(0, 2000));
      await tester.pumpAndSettle();
      expect(find.text('Preferencias guardadas.'), findsOneWidget);
    });

    testWidgets('franja resumen, seleccionar todo / limpiar y restablecer sin llamar a la API', (tester) async {
      final m = await montar(tester);
      await desdeMenu(tester, 'Alertas');
      expect(find.textContaining('Cercanía: '), findsOneWidget);
      expect(find.textContaining('Distritos: '), findsOneWidget);
      await tocar(tester, find.text('Recibir alertas preventivas'));
      final antes = m.api.solicitudes.length;
      await tocar(tester, find.text('Seleccionar todo').first);
      await tocar(tester, find.text('Limpiar').first);
      await tocar(tester, find.widgetWithText(FilterChip, 'Ayacucho'));
      await tester.drag(find.byType(ListView).last, const Offset(0, 2000));
      await tester.pumpAndSettle();
      expect(find.text('Distritos: 1'), findsOneWidget);
      await verEnLista(tester, find.text('Restablecer cambios'));
      await tocar(tester, find.text('Restablecer cambios'));
      await tester.drag(find.byType(ListView).last, const Offset(0, 2000));
      await tester.pumpAndSettle();
      expect(find.text('Distritos: 0'), findsOneWidget);
      expect(m.api.solicitudes.where((s) => s.metodo != 'GET'), isEmpty);
      expect(m.api.solicitudes.length, antes);
    });

    testWidgets('cercanía: sin ubicación vigente lo sugiere; el permiso denegado no envía nada', (tester) async {
      final m = await montar(tester);
      m.servidor.preferencias = {...m.servidor.preferencias, 'preventivasActivas': true, 'cercaniaActiva': true};
      await desdeMenu(tester, 'Alertas');
      await verEnLista(tester, find.textContaining('Sin ubicación vigente'));
      expect(find.textContaining('Sin ubicación vigente'), findsOneWidget);
      await verEnLista(tester, find.text('Compartir mi ubicación para alertas'));
      await tocar(tester, find.text('Compartir mi ubicación para alertas'));
      await tester.drag(find.byType(ListView).last, const Offset(0, 2000));
      await tester.pumpAndSettle();
      expect(find.textContaining('No diste permiso de ubicación'), findsOneWidget);
      expect(m.api.contar('PUT', '/ciudadano/alertas/ubicacion'), 0);
    });

    testWidgets('cercanía: compartir envía una sola lectura al pulsar y muestra la vigencia', (tester) async {
      final ubicacion = UbicacionConcedida();
      final m = await montar(
        tester,
        ubicacion: ubicacion,
        antes: (req) async => req.method == 'PUT' && req.url.path.endsWith('/ciudadano/alertas/ubicacion')
            ? respuestaJson(200, {
                'preventivasActivas': true,
                'distritos': <String>[],
                'categorias': ['robo'],
                'cercaniaActiva': true,
                'seguimientoActivo': true,
                'ubicacion': {
                  'actualizadaEn': ahoraFijo.toIso8601String(),
                  'venceEn': ahoraFijo.add(const Duration(hours: 24)).toIso8601String(),
                  'vigente': true,
                },
              })
            : null,
      );
      m.servidor.preferencias = {...m.servidor.preferencias, 'preventivasActivas': true, 'cercaniaActiva': true};
      await desdeMenu(tester, 'Alertas');
      expect(ubicacion.llamadas, 0, reason: 'abrir Alertas no pide la ubicación');
      await verEnLista(tester, find.text('Compartir mi ubicación para alertas'));
      await tocar(tester, find.text('Compartir mi ubicación para alertas'));
      expect(ubicacion.llamadas, 1);
      final put = m.api.solicitudes.singleWhere((s) => s.metodo == 'PUT' && s.ruta.endsWith('/ciudadano/alertas/ubicacion'));
      expect(jsonDecode(put.cuerpo), {'latitud': -13.16, 'longitud': -74.22});
      await verEnLista(tester, find.textContaining('Ubicación actualizada hace un momento'));
      expect(find.textContaining('Ubicación actualizada hace un momento'), findsOneWidget);
      await verEnLista(tester, find.text('Dejar de compartir'));
      expect(find.text('Dejar de compartir'), findsOneWidget);
      expect(find.text('Actualizar mi ubicación'), findsOneWidget);
      expect(find.textContaining('Ubicación compartida vigente'), findsOneWidget);
    });

    testWidgets('sin sesión explica que requiere cuenta y no consulta preferencias', (tester) async {
      final m = await montar(tester, conSesion: false);
      await desdeMenu(tester, 'Alertas');
      expect(find.textContaining('requieren una cuenta'), findsOneWidget);
      expect(m.api.contar('GET', '/ciudadano/alertas/preferencias'), 0);
    });
  });

  group('Push (C4, con doble)', () {
    testWidgets('con sesión registra el token ligado a la sesión; un aviso recibido refresca el contador y tocar la notificación abre Avisos', (tester) async {
      final push = PushDoble();
      final m = await montar(
        tester,
        push: push,
        antes: (req) async => req.url.path.endsWith('/dispositivos') ? respuestaJson(204, null) : null,
      );
      expect(push.activaciones, 1);
      final registro = m.api.solicitudes.singleWhere((s) => s.metodo == 'POST' && s.ruta.endsWith('/dispositivos'));
      expect(jsonDecode(registro.cuerpo), {'token': 'token-fcm-de-prueba-0123456789', 'plataforma': 'android'});
      final antes = m.api.contar('GET', '/avisos/contador');
      m.servidor.avisos = [aviso('a9', 'AUTOR_ESTADO', referencia: 'INC-AAAAA-AAAA1')];
      push.recibidosCtl.add('a9');
      await tester.pumpAndSettle();
      expect(m.api.contar('GET', '/avisos/contador'), antes + 1);
      push.abiertosCtl.add('a9');
      await tester.pumpAndSettle();
      expect(find.text('Tu reporte cambió de estado'), findsOneWidget);
    });

    testWidgets('sin sesión no se pide permiso de notificaciones', (tester) async {
      final push = PushDoble();
      await montar(tester, conSesion: false, push: push);
      expect(push.activaciones, 0);
    });
  });
}
