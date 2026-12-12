import 'package:ayni_safe/aplicacion/reporte_controlador.dart';
import 'package:ayni_safe/datos/contenido_repositorio.dart';
import 'package:ayni_safe/presentacion/componentes/bloque_contactos.dart';
import 'package:ayni_safe/presentacion/pantallas/reporte_pantalla.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;

import 'dobles.dart';
import 'navegacion_perfil_test.dart' show enBarra, montar, tocar;
import 'reporte_pantalla_test.dart' show Montaje, escribir, pulsar;

/// Tareas 5.3 y 5.4 (asistente-redaccion-reporte): recuadro, tarjeta, diálogo de reemplazo, casos
/// graves y accesibilidad. La API es un doble; el teléfono real queda para la prueba manual (6.3).
const String etiquetaTexto = 'Cuéntanos qué pasa con tus palabras';
const String texto = 'me arrebataron el celular en la plaza hace un rato';
const String titulo = 'Sugerencia: revísala antes de enviar';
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

Future<void> ordenar(WidgetTester tester, [String t = texto]) async {
  await escribir(tester, etiquetaTexto, t);
  await pulsar(tester, find.byKey(const Key('ordenarReporte')));
}

String descripcion(WidgetTester tester) => textoDe(tester, 'Describe lo sucedido');

void main() {
  testWidgets('invitado: sin recuadro del asistente y con teléfono obligatorio', (tester) async {
    await montarPantalla(tester, token: null);
    expect(find.byKey(const Key('recuadroAsistente')), findsNothing);
    expect(find.widgetWithText(TextField, 'Teléfono de contacto'), findsOneWidget);
  });

  testWidgets('con cuenta: el recuadro va bajo la introducción y antes de la categoría, con el aviso de envío externo', (tester) async {
    final m = await montarPantalla(tester);
    final recuadro = tester.getTopLeft(find.byKey(const Key('recuadroAsistente'))).dy;
    expect(recuadro, greaterThan(tester.getTopLeft(find.text('Nuevo reporte')).dy));
    expect(recuadro, lessThan(tester.getTopLeft(find.byKey(const Key('reporteCategoria'))).dy));
    expect(find.text('Ordenar mi reporte'), findsOneWidget);
    expect(find.textContaining('servicio de IA externo'), findsOneWidget);
    expect(find.textContaining('AyniSafe no lo guarda'), findsOneWidget);
    // Escribir no envía nada.
    await escribir(tester, etiquetaTexto, texto);
    expect(pedidos(m), 0);
  });

  testWidgets('texto corto: error de campo con texto e icono, sin solicitud', (tester) async {
    final m = await montarPantalla(tester);
    await ordenar(tester, 'hola');
    expect(find.textContaining('Escribe entre 5 y 1500 caracteres'), findsOneWidget);
    expect(find.byIcon(Icons.error_outline), findsWidgets);
    expect(pedidos(m), 0);
  });

  testWidgets('aplicar rellena categoría y descripción, editables, sin enviar', (tester) async {
    final m = await montarPantalla(tester);
    await ordenar(tester);
    expect(find.text(titulo), findsOneWidget);
    expect(find.text('Categoría: Robo'), findsOneWidget);
    await pulsar(tester, find.byKey(const Key('aplicarSugerencia')));
    expect(find.byType(AlertDialog), findsNothing);
    expect(descripcion(tester), robo['descripcion']);
    expect(
      find.descendant(of: find.byKey(const Key('reporteCategoria')), matching: find.text('Robo')),
      findsOneWidget,
    );
    expect(find.textContaining('Sugerencia aplicada'), findsOneWidget);
    expect(m.envios, isEmpty);
    await escribir(tester, 'Describe lo sucedido', 'Lo cuento con mis palabras');
    expect(m.controlador.descripcion, 'Lo cuento con mis palabras');
  });

  testWidgets('con una descripción escrita, pide confirmar: cancelar no cambia nada y reemplazar aplica', (tester) async {
    await montarPantalla(tester);
    await escribir(tester, 'Describe lo sucedido', 'Lo que ya había escrito');
    await ordenar(tester);
    await pulsar(tester, find.byKey(const Key('aplicarSugerencia')));
    expect(find.text('¿Reemplazar lo que escribiste?'), findsOneWidget);
    await tester.tap(find.text('Cancelar'));
    await tester.pumpAndSettle();
    expect(descripcion(tester), 'Lo que ya había escrito');
    expect(find.byKey(const Key('aplicarSugerencia')), findsOneWidget);
    await pulsar(tester, find.byKey(const Key('aplicarSugerencia')));
    await tester.tap(find.text('Reemplazar'));
    await tester.pumpAndSettle();
    expect(descripcion(tester), robo['descripcion']);
  });

  testWidgets('sin red: aviso con reintento, el texto sigue y el formulario igual', (tester) async {
    await montarPantalla(tester, responder: (_) async => throw http.ClientException('sin red'));
    await ordenar(tester);
    expect(find.text(textoAsistenteSinConexion), findsOneWidget);
    expect(find.text('Reintentar'), findsOneWidget);
    expect(textoDe(tester, etiquetaTexto), texto);
    expect(find.text(titulo), findsNothing);
  });

  testWidgets('desactivado: el recuadro desaparece y el texto pasa a la descripción vacía', (tester) async {
    await montarPantalla(
      tester,
      responder: (_) async => respuestaJson(503, errorJson('ASISTENTE_DESACTIVADO')),
    );
    await ordenar(tester);
    expect(find.byKey(const Key('recuadroAsistente')), findsNothing);
    expect(descripcion(tester), texto);
    expect(find.textContaining('no está disponible en esta versión'), findsOneWidget);
  });

  testWidgets('caso grave sin contactos aprobados: aviso de no disponibles, sin ningún número', (tester) async {
    await montarPantalla(tester, sugerencia: {...robo, 'peligroInmediato': true});
    await ordenar(tester);
    final tarjeta = find.byKey(const Key('tarjetaSugerencia'));
    expect(
      find.descendant(of: tarjeta, matching: find.textContaining('aún no están disponibles')),
      findsOneWidget,
    );
    expect(find.descendant(of: tarjeta, matching: find.textContaining('Llamar al')), findsNothing);
    expect(find.descendant(of: tarjeta, matching: find.textContaining(RegExp(r'\d{3}'))), findsNothing);
  });

  testWidgets('ningún texto de la tarjeta promete ayuda', (tester) async {
    for (final peligro in [false, true]) {
      // Un árbol nuevo por caso: si no, la pantalla anterior conserva su estado.
      await tester.pumpWidget(const SizedBox());
      await montarPantalla(tester, sugerencia: {...robo, 'peligroInmediato': peligro});
      await ordenar(tester);
      final textos = tester
          .widgetList<Text>(find.descendant(of: find.byKey(const Key('tarjetaSugerencia')), matching: find.byType(Text)))
          .map((t) => t.data ?? '')
          .join(' ');
      expect(textos, isNot(matches(RegExp(r'(enviamos|enviaremos|se envi[óo]|ayuda en camino|van en camino|ya llega|avisamos a)', caseSensitive: false))));
    }
  });

  testWidgets('accesibilidad: título anunciado, «Aplicar» identificable, objetivos de 48 y texto al 200 % sin desbordes', (tester) async {
    final semantica = tester.ensureSemantics();
    await montarPantalla(tester, sugerencia: {...robo, 'peligroInmediato': true});
    await ordenar(tester);
    final nodoTitulo = tester.getSemantics(find.text(titulo));
    expect(nodoTitulo.flagsCollection.isHeader, isTrue);
    expect(nodoTitulo.flagsCollection.isLiveRegion, isTrue);
    expect(find.bySemanticsLabel('Aplicar'), findsOneWidget);
    await expectLater(tester, meetsGuideline(androidTapTargetGuideline));
    await expectLater(tester, meetsGuideline(labeledTapTargetGuideline));

    // Texto al 200 % en una pantalla estrecha.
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
    await ordenar(tester);
    final tarjeta = find.byKey(const Key('tarjetaSugerencia'));
    final llamar = find.descendant(of: tarjeta, matching: find.widgetWithText(OutlinedButton, 'Llamar al 123'));
    expect(llamar, findsOneWidget);
    expect(find.descendant(of: tarjeta, matching: find.textContaining('AyniSafe no despacha emergencias')), findsOneWidget);
    await tocar(tester, llamar);
    expect(m.marcador.abiertos, ['123']);
    expect(m.api.solicitudes.where((s) => s.metodo == 'POST' && s.ruta.endsWith('/incidentes')), isEmpty);
  });
}
