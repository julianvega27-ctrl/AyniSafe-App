import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'dobles.dart';
import 'navegacion_perfil_test.dart' as nav;
import 'reporte_pantalla_test.dart'
    show
        Montaje,
        completarPaso1,
        continuarAlPaso2,
        elegirCategoria,
        escribir,
        marcarYConfirmarPunto,
        pulsar;

/// Formulario en dos pasos (cambio `ajustes-ui-ux-movil`): validación del paso 1, conservación de lo
/// escrito al ir y volver, envío solo desde el paso 2 y regreso al paso 1 ante un error de campo.
void main() {
  testWidgets(
    'Continuar con datos incompletos muestra los errores y permanece en el paso 1',
    (tester) async {
      final m = Montaje(token: 'tok');
      await tester.pumpWidget(m.widget());
      await tester.pumpAndSettle();
      expect(find.text('Paso 1 de 2'), findsOneWidget);
      await pulsar(tester, find.text('Continuar'));
      expect(m.controlador.paso, 1);
      expect(find.text('Elige una categoría.'), findsOneWidget);
      expect(find.textContaining('Describe el hecho en'), findsOneWidget);
      expect(find.byIcon(Icons.error_outline), findsWidgets);
      expect(m.envios, isEmpty);
    },
  );

  testWidgets('volver conserva lo escrito, lo marcado y el punto confirmado', (
    tester,
  ) async {
    final m = Montaje(token: 'tok');
    await tester.pumpWidget(m.widget());
    await tester.pumpAndSettle();
    await completarPaso1(tester, categoria: 'Pelea');
    await continuarAlPaso2(tester);
    await marcarYConfirmarPunto(tester);
    expect(find.text('Paso 2 de 2'), findsOneWidget);
    expect(find.text('Ubicación y evidencia'), findsOneWidget);
    await pulsar(tester, find.byKey(const Key('volverPaso1')));
    expect(find.text('Paso 1 de 2'), findsOneWidget);
    expect(find.text('Nuevo reporte'), findsOneWidget);
    expect(m.controlador.categoriaId, 'pelea');
    expect(m.controlador.descripcion, 'Me arrebataron el celular');
    expect(m.controlador.punto, isNotNull);
    await continuarAlPaso2(tester);
    expect(find.text('Punto elegido en el mapa'), findsOneWidget);
    expect(m.envios, isEmpty, reason: 'ir y volver no envía nada');
  });

  testWidgets(
    'el envío ocurre solo desde el paso 2 y la carga es la de siempre',
    (tester) async {
      final m = Montaje(token: 'tok');
      await tester.pumpWidget(m.widget());
      await tester.pumpAndSettle();
      await completarPaso1(tester);
      expect(find.text('Enviar reporte'), findsNothing);
      await continuarAlPaso2(tester);
      await marcarYConfirmarPunto(tester);
      await pulsar(tester, find.text('Enviar reporte'));
      expect(m.envios, hasLength(1));
      expect(m.envios.single.json!['categoriaId'], 'robo');
      expect(m.envios.single.json!['descripcion'], 'Me arrebataron el celular');
      expect(find.text('Reporte registrado'), findsOneWidget);
    },
  );

  testWidgets(
    'el servidor rechaza la descripción: vuelve al paso 1 con el error junto al campo',
    (tester) async {
      final m = Montaje(token: 'tok');
      m.responderEnvio = (_) async => respuestaJson(
        400,
        errorJson(
          'VALIDATION_ERROR',
          campos: {'descripcion': 'Descripción no válida según el servidor.'},
        ),
      );
      await tester.pumpWidget(m.widget());
      await tester.pumpAndSettle();
      await completarPaso1(tester);
      await continuarAlPaso2(tester);
      await marcarYConfirmarPunto(tester);
      await pulsar(tester, find.text('Enviar reporte'));
      expect(m.controlador.paso, 1);
      expect(find.text('Paso 1 de 2'), findsOneWidget);
      expect(
        find.text('Descripción no válida según el servidor.'),
        findsOneWidget,
      );
      expect(m.controlador.punto, isNotNull, reason: 'no se pierde el resto');
    },
  );

  testWidgets('un error del paso 2 no devuelve al paso 1', (tester) async {
    final m = Montaje();
    await tester.pumpWidget(m.widget());
    await tester.pumpAndSettle();
    await completarPaso1(tester);
    await continuarAlPaso2(tester);
    await marcarYConfirmarPunto(tester);
    await pulsar(tester, find.text('Enviar reporte'));
    expect(m.controlador.paso, 2);
    expect(m.envios, isEmpty);
    expect(find.textContaining('teléfono de contacto'), findsWidgets);
  });

  testWidgets(
    'reiniciar vuelve al paso 1',
    (tester) async {
      final m = Montaje(token: 'tok');
      await tester.pumpWidget(m.widget());
      await tester.pumpAndSettle();
      m.controlador.paso = 2;
      m.controlador.reiniciar();
      expect(m.controlador.paso, 1);
    },
  );

  testWidgets(
    'atrás desde el paso 2 vuelve al paso 1 y desde el paso 1 va a Inicio',
    (tester) async {
      await nav.montar(tester);
      await nav.tocar(tester, nav.enBarra('Reportar'));
      await elegirCategoria(tester, 'Robo');
      await escribir(
        tester,
        'Describe lo sucedido',
        'Me arrebataron el celular',
      );
      await continuarAlPaso2(tester);
      expect(find.text('Paso 2 de 2'), findsOneWidget);
      await tester.binding.handlePopRoute();
      await tester.pumpAndSettle();
      expect(find.text('Paso 1 de 2'), findsOneWidget);
      expect(find.text('Me arrebataron el celular'), findsOneWidget);
      await tester.binding.handlePopRoute();
      await tester.pumpAndSettle();
      expect(find.text('Paso 1 de 2'), findsNothing);
    },
  );
}
