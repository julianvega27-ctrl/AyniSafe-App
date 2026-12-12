import 'package:ayni_safe/datos/contenido_repositorio.dart';
import 'package:ayni_safe/presentacion/componentes/conoce_ayni_safe.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'dobles.dart';

Map<String, Object?> v9() {
  final c = contenidoJson();
  c['version'] = 9;
  c['app'] = {
    'estado': 'aprobado',
    'finalidad': 'Finalidad de prueba de AyniSafe.',
    'funcionamiento': 'Funcionamiento de prueba de AyniSafe.',
    'pasos': [
      for (final i in [1, 2, 3, 4])
        {'titulo': 'Paso $i de prueba', 'texto': 'Texto del paso $i.'},
    ],
    'destinatario': 'Destinatario de prueba.',
    'mapa': 'Mapa de prueba.',
    'importante': ['Primera viñeta.', 'Segunda viñeta.'],
    'enlaces': {
      'privacidad': 'Privacidad de prueba',
      'desarrolladores': 'Equipo de prueba',
    },
  };
  return c;
}

Future<void> montar(
  WidgetTester tester,
  Map<String, Object?> json, {
  double escala = 1,
}) async {
  tester.view.physicalSize = const Size(360, 800);
  tester.view.devicePixelRatio = 1;
  addTearDown(tester.view.reset);
  await tester.pumpWidget(
    conTema(
      MediaQuery(
        data: MediaQueryData(
          textScaler: TextScaler.linear(escala),
          size: const Size(360, 800),
        ),
        child: Scaffold(
          body: SingleChildScrollView(
            child: ConoceAyniSafe(contenido: ContenidoPublico.desdeJson(json)!),
          ),
        ),
      ),
    ),
  );
  await tester.pumpAndSettle();
}

void main() {
  testWidgets(
    'versión 9: banner con la marca, tarjetas, pasos, importante y enlaces con su descripción',
    (tester) async {
      await montar(tester, v9());
      expect(find.text('AyniSafe'), findsOneWidget);
      expect(find.text('Finalidad'), findsOneWidget);
      expect(find.text('¿Cómo funciona?'), findsOneWidget);
      expect(find.text('1. Paso 1 de prueba'), findsOneWidget);
      expect(find.text('4. Paso 4 de prueba'), findsOneWidget);
      expect(find.text('¿A quién se dirige?'), findsOneWidget);
      expect(find.text('¿Qué verás en el mapa?'), findsOneWidget);
      expect(find.text('Importante'), findsOneWidget);
      expect(find.text('Segunda viñeta.'), findsOneWidget);
      expect(find.widgetWithText(ListTile, 'Privacidad'), findsOneWidget);
      expect(find.text('Equipo de prueba'), findsOneWidget);
      // Sin lema bajo la marca ni un segundo «Cómo funciona».
      expect(find.text('Cómo funciona'), findsNothing);
    },
  );

  testWidgets(
    'contenido anterior: dos tarjetas con los textos previos, sin tarjetas vacías',
    (tester) async {
      await montar(tester, contenidoJson());
      expect(find.text('Finalidad de prueba de AyniSafe.'), findsOneWidget);
      expect(find.text('Cómo funciona'), findsOneWidget);
      expect(
        find.text('Funcionamiento de prueba de AyniSafe.'),
        findsOneWidget,
      );
      expect(find.text('¿A quién se dirige?'), findsNothing);
      expect(find.text('Importante'), findsNothing);
    },
  );

  testWidgets(
    'estructura incompleta o no aprobada: no se muestran tarjetas supuestas',
    (tester) async {
      final incompleto = v9();
      (incompleto['app']! as Map<String, Object?>)['importante'] = <String>[];
      await montar(tester, incompleto);
      expect(find.text('¿Cómo funciona?'), findsNothing);
      expect(find.text('Cómo funciona'), findsOneWidget);
      final pendiente = contenidoJson();
      pendiente['app'] = {'estado': 'pendiente'};
      await montar(tester, pendiente);
      expect(find.textContaining('aún no está disponible'), findsOneWidget);
      expect(find.text('Finalidad'), findsNothing);
    },
  );

  testWidgets(
    'texto al 200 % en pantalla estrecha: sin desbordes y títulos como encabezados',
    (tester) async {
      final semantica = tester.ensureSemantics();
      await montar(tester, v9(), escala: 2);
      expect(tester.takeException(), isNull);
      final nodo = tester.getSemantics(find.text('Importante'));
      expect(nodo.label, 'Importante');
      expect(nodo.flagsCollection.isHeader, isTrue);
      semantica.dispose();
    },
  );
}
