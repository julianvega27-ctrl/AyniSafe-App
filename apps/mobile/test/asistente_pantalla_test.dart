import 'dart:async';

import 'package:ayni_safe/aplicacion/reporte_controlador.dart';
import 'package:ayni_safe/datos/contenido_repositorio.dart';
import 'package:ayni_safe/presentacion/componentes/bloque_contactos.dart';
import 'package:ayni_safe/presentacion/pantallas/reporte_pantalla.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;

import 'dobles.dart';
import 'navegacion_perfil_test.dart' show enBarra, montar, tocar;
import 'reporte_pantalla_test.dart' show Montaje, elegirCategoria, escribir, irAlPaso2, pulsar;

/// Asistente de redacción en su pantalla propia (cambio `ajustes-ui-ux-movil`): burbuja «Reporte IA»,
/// tarjeta «Sugerencia de la IA», editar y usar, diálogo de reemplazo, casos graves y accesibilidad. La API es un doble; el teléfono real queda para la prueba manual (6.3).
const String etiquetaTexto = 'Cuéntanos qué pasa con tus palabras';
const String texto = 'me arrebataron el celular en la plaza hace un rato';
const String titulo = 'Sugerencia de la IA';
const Map<String, Object?> robo = {
  'categoriaId': 'robo',
  'descripcion': 'Me arrebataron el celular en la plaza.',
  'peligroInmediato': false,
};

/// Sin contactos aprobados (estado actual del catálogo): el bloque muestra su aviso, sin números.
Widget sinContactos(BuildContext _) =>
    BloqueContactos(contenido: ContenidoPublico.desdeJson(contenidoJson())!);

Future<Montaje> montarPantalla(
  WidgetTester tester, {
  String? token = 'tok',
  Map<String, Object?>? sugerencia = robo,
  Future<http.Response> Function(http.Request)? responder,
}) async {
  final m = Montaje(token: token);
  m.responderEnvio = (req) async {
    if (req.url.path.endsWith('/incidentes/sugerencia')) {
      return responder != null ? responder(req) : respuestaJson(200, {'sugerencia': sugerencia});
    }
    return respuestaJson(201, {});
  };
  await tester.pumpWidget(
    conTema(
      Scaffold(
        body: ReportePantalla(
          controlador: m.controlador,
          cargarContornos: () async => const [],
          mostrarTeselas: false,
          contactosEmergencia: sinContactos,
        ),
      ),
    ),
  );
  await tester.pumpAndSettle();
  return m;
}

int pedidos(Montaje m) => m.api.contar('POST', '/incidentes/sugerencia');

const burbuja = Key('burbujaReporteIa');

Future<void> abrirAsistente(WidgetTester tester) async {
  await pulsar(tester, find.byKey(burbuja));
  expect(find.text('Asistente IA para reportar'), findsOneWidget);
}

/// Escribe en el asistente y pulsa «Analizar con IA».
Future<void> ordenar(WidgetTester tester, [String t = texto]) async {
  await escribir(tester, etiquetaTexto, t);
  await pulsar(tester, find.byKey(const Key('ordenarReporte')));
}

String descripcion(WidgetTester tester) => textoDe(tester, 'Describe lo sucedido');

void main() {
  testWidgets('invitado: sin burbuja y con teléfono obligatorio en el paso 2', (tester) async {
    await montarPantalla(tester, token: null);
    expect(find.byKey(burbuja), findsNothing);
    await irAlPaso2(tester);
    expect(find.widgetWithText(TextField, 'Teléfono de contacto'), findsOneWidget);
  });

  testWidgets('con cuenta: la burbuja está solo en el paso 1 y abre el asistente con el aviso de envío externo', (tester) async {
    final m = await montarPantalla(tester);
    expect(find.byKey(burbuja), findsOneWidget);
    expect(find.text('Reporte IA'), findsOneWidget);
    expect(find.byKey(const Key('recuadroAsistente')), findsNothing);
    await irAlPaso2(tester);
    expect(find.byKey(burbuja), findsNothing);
    await pulsar(tester, find.byKey(const Key('volverPaso1')));
    expect(find.byKey(burbuja), findsOneWidget);
    await abrirAsistente(tester);
    expect(find.text('Analizar con IA'), findsOneWidget);
    expect(find.textContaining('servicio de IA externo'), findsOneWidget);
    expect(find.textContaining('no se guarda'), findsOneWidget);
    // ADR-012, opción E: pide no incluir datos personales.
    expect(find.textContaining('No incluyas nombres, teléfonos ni datos de salud.'), findsOneWidget);
    expect(find.textContaining('Momento sugerido'), findsNothing);
    // Escribir no envía nada.
    await escribir(tester, etiquetaTexto, texto);
    expect(pedidos(m), 0);
  });

  testWidgets('texto corto: error de campo con texto e icono, sin solicitud', (tester) async {
    final m = await montarPantalla(tester);
    await abrirAsistente(tester);
    await ordenar(tester, 'hola');
    expect(find.textContaining('Escribe entre 5 y 1500 caracteres'), findsOneWidget);
    expect(find.byIcon(Icons.error_outline), findsWidgets);
    expect(pedidos(m), 0);
  });

  testWidgets('usar la sugerencia rellena categoría y descripción, editables, sin enviar', (tester) async {
    final m = await montarPantalla(tester);
    await abrirAsistente(tester);
    await ordenar(tester);
    expect(find.text(titulo), findsOneWidget);
    expect(find.text('Categoría sugerida: Robo'), findsOneWidget);
    expect(find.text('Puedes editar antes de enviar.'), findsOneWidget);
    await pulsar(tester, find.byKey(const Key('aplicarSugerencia')));
    expect(find.byType(AlertDialog), findsNothing);
    // Vuelve al paso 1 con lo sugerido.
    expect(find.text('Asistente IA para reportar'), findsNothing);
    expect(descripcion(tester), robo['descripcion']);
    expect(
      find.descendant(of: find.byKey(const Key('reporteCategoria')), matching: find.text('Robo')),
      findsOneWidget,
    );
    expect(m.envios, isEmpty);
    await escribir(tester, 'Describe lo sucedido', 'Lo cuento con mis palabras');
    expect(m.controlador.descripcion, 'Lo cuento con mis palabras');
  });

  testWidgets('editar la descripción sugerida: el formulario recibe lo que se dejó', (tester) async {
    final m = await montarPantalla(tester);
    await abrirAsistente(tester);
    await ordenar(tester);
    await pulsar(tester, find.byKey(const Key('editarSugerencia')));
    await escribir(tester, 'Descripción sugerida', 'Descripción corregida por mí');
    await pulsar(tester, find.byKey(const Key('aplicarSugerencia')));
    expect(descripcion(tester), 'Descripción corregida por mí');
    expect(m.controlador.categoriaSugerida, 'robo');
    expect(m.envios, isEmpty);
  });

  testWidgets('con una descripción escrita, pide confirmar: cancelar no cambia nada y reemplazar aplica', (tester) async {
    final m = await montarPantalla(tester);
    await escribir(tester, 'Describe lo sucedido', 'Lo que ya había escrito');
    await abrirAsistente(tester);
    await ordenar(tester);
    await pulsar(tester, find.byKey(const Key('aplicarSugerencia')));
    expect(find.text('¿Reemplazar lo que escribiste?'), findsOneWidget);
    await tester.tap(find.text('Cancelar'));
    await tester.pumpAndSettle();
    expect(m.controlador.descripcion, 'Lo que ya había escrito');
    expect(find.byKey(const Key('aplicarSugerencia')), findsOneWidget);
    await pulsar(tester, find.byKey(const Key('aplicarSugerencia')));
    await tester.tap(find.text('Reemplazar'));
    await tester.pumpAndSettle();
    expect(descripcion(tester), robo['descripcion']);
  });

  testWidgets('el envío no depende del asistente: se puede completar con la respuesta pendiente', (tester) async {
    final espera = Completer<http.Response>();
    final m = await montarPantalla(tester, responder: (_) => espera.future);
    await abrirAsistente(tester);
    await escribir(tester, etiquetaTexto, texto);
    await tester.tap(find.byKey(const Key('ordenarReporte')));
    await tester.pump();
    // Cierra el asistente sin esperar y completa el formulario.
    await tester.pageBack();
    await tester.pumpAndSettle();
    await elegirCategoria(tester, 'Robo');
    await escribir(tester, 'Describe lo sucedido', 'Me arrebataron el celular');
    expect(find.byKey(const Key('burbujaReporteIa')), findsOneWidget);
    await pulsar(tester, find.text('Continuar'));
    expect(find.text('Paso 2 de 2'), findsOneWidget);
    espera.complete(respuestaJson(200, {'sugerencia': robo}));
    await tester.pumpAndSettle();
    expect(m.controlador.descripcion, 'Me arrebataron el celular', reason: 'la sugerencia tardía no pisa el formulario');
  });

  testWidgets('sin red: aviso con reintento, el texto sigue y se puede volver al formulario', (tester) async {
    await montarPantalla(tester, responder: (_) async => throw http.ClientException('sin red'));
    await abrirAsistente(tester);
    await ordenar(tester);
    expect(find.text(textoAsistenteSinConexion), findsOneWidget);
    expect(find.text('Reintentar'), findsOneWidget);
    expect(textoDe(tester, etiquetaTexto), texto);
    expect(find.text(titulo), findsNothing);
  });

  testWidgets('desactivado: vuelve al formulario, la burbuja desaparece y el texto pasa a la descripción vacía', (tester) async {
    await montarPantalla(
      tester,
      responder: (_) async => respuestaJson(503, errorJson('ASISTENTE_DESACTIVADO')),
    );
    await abrirAsistente(tester);
    await ordenar(tester);
    expect(find.text('Asistente IA para reportar'), findsNothing);
    expect(find.byKey(burbuja), findsNothing);
    expect(descripcion(tester), texto);
    expect(find.textContaining('no está disponible en esta versión'), findsOneWidget);
  });

  testWidgets('caso grave sin contactos aprobados: aviso de no disponibles, sin ningún número', (tester) async {
    await montarPantalla(tester, sugerencia: {...robo, 'peligroInmediato': true});
    await abrirAsistente(tester);
    await ordenar(tester);
    final tarjeta = find.byKey(const Key('tarjetaSugerencia'));
    expect(
      find.descendant(of: tarjeta, matching: find.textContaining('aún no están disponibles')),
      findsOneWidget,
    );
    expect(find.descendant(of: tarjeta, matching: find.text('Llamar')), findsNothing);
    expect(find.descendant(of: tarjeta, matching: find.textContaining(RegExp(r'\d{3}'))), findsNothing);
  });

  testWidgets('ningún texto de la tarjeta promete ayuda', (tester) async {
    for (final peligro in [false, true]) {
      // Un árbol nuevo por caso: si no, la pantalla anterior conserva su estado.
      await tester.pumpWidget(const SizedBox());
      await montarPantalla(tester, sugerencia: {...robo, 'peligroInmediato': peligro});
      await abrirAsistente(tester);
      await ordenar(tester);
      final textos = tester
          .widgetList<Text>(find.descendant(of: find.byKey(const Key('tarjetaSugerencia')), matching: find.byType(Text)))
          .map((t) => t.data ?? '')
          .join(' ');
      expect(textos, isNot(matches(RegExp(r'(enviamos|enviaremos|se envi[óo]|ayuda en camino|van en camino|ya llega|avisamos a)', caseSensitive: false))));
    }
  });

  testWidgets('accesibilidad: título anunciado, botones identificables, objetivos de 48 y texto al 200 % sin desbordes', (tester) async {
    final semantica = tester.ensureSemantics();
    await montarPantalla(tester, sugerencia: {...robo, 'peligroInmediato': true});
    await abrirAsistente(tester);
    await ordenar(tester);
    final nodoTitulo = tester.getSemantics(find.text(titulo));
    expect(nodoTitulo.flagsCollection.isHeader, isTrue);
    expect(nodoTitulo.flagsCollection.isLiveRegion, isTrue);
    expect(find.bySemanticsLabel('Usar sugerencia'), findsOneWidget);
    expect(find.bySemanticsLabel('Editar'), findsOneWidget);
    await expectLater(tester, meetsGuideline(androidTapTargetGuideline));
    await expectLater(tester, meetsGuideline(labeledTapTargetGuideline));

    // Texto al 200 % en una pantalla estrecha: la burbuja no tapa «Continuar».
    await tester.pumpWidget(const SizedBox());
    tester.view.physicalSize = const Size(360, 800);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.reset);
    final m = Montaje(token: 'tok');
    m.responderEnvio = (_) async => respuestaJson(200, {'sugerencia': {...robo, 'peligroInmediato': true}});
    await tester.pumpWidget(
      MediaQuery(
        data: const MediaQueryData(textScaler: TextScaler.linear(2), size: Size(360, 800)),
        child: conTema(
          Scaffold(
            body: ReportePantalla(
              controlador: m.controlador,
              cargarContornos: () async => const [],
              mostrarTeselas: false,
              contactosEmergencia: sinContactos,
            ),
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();
    await tester.ensureVisible(find.text('Continuar'));
    await tester.pumpAndSettle();
    final continuar = tester.getRect(find.text('Continuar'));
    final bola = tester.getRect(find.byKey(burbuja));
    expect(continuar.overlaps(bola), isFalse, reason: 'la burbuja no tapa «Continuar»');
    await abrirAsistente(tester);
    await ordenar(tester);
    expect(find.text(titulo), findsOneWidget);
    expect(tester.takeException(), isNull);
    semantica.dispose();
  });

  testWidgets('app completa: en un caso grave la tarjeta muestra los contactos aprobados y «Llamar» abre el marcador', (tester) async {
    final m = await montar(
      tester,
      contenido: contenidoJson(
        contactosAprobados: true,
        contactos: [
          {'institucion': 'Institución de prueba', 'numero': '123', 'cobertura': 'Zona de prueba', 'fuente': 'Fuente de prueba', 'verificadoAt': '2026-11-01'},
        ],
      ),
    );
    final previo = m.api.manejador;
    m.api.manejador = (req) async => req.url.path.endsWith('/incidentes/sugerencia')
        ? respuestaJson(200, {'sugerencia': {...robo, 'peligroInmediato': true}})
        : previo(req);
    await tocar(tester, enBarra('Reportar'));
    await abrirAsistente(tester);
    await ordenar(tester);
    final tarjeta = find.byKey(const Key('tarjetaSugerencia'));
    final llamar = find.descendant(of: tarjeta, matching: find.byKey(const Key('llamar-123')));
    expect(llamar, findsOneWidget);
    expect(find.descendant(of: tarjeta, matching: find.textContaining('AyniSafe no despacha emergencias')), findsOneWidget);
    await tocar(tester, llamar);
    expect(m.marcador.abiertos, ['123']);
    expect(m.api.solicitudes.where((s) => s.metodo == 'POST' && s.ruta.endsWith('/incidentes')), isEmpty);
  });
}
