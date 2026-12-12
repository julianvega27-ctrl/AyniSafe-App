import 'package:ayni_safe/presentacion/componentes/marca_ayni_safe.dart';
import 'package:ayni_safe/presentacion/pantallas/inicio_pantalla.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'navegacion_perfil_test.dart' show montar;

void main() {
  group('Inicio con el logo propio (ajustes-ui-ux-movil)', () {
    testWidgets(
      'el bloque «¿Necesitas reportar?» muestra el símbolo y no el escudo con cruz',
      (tester) async {
        await montar(tester);
        expect(find.byType(InicioPantalla), findsOneWidget);
        expect(find.byType(SimboloAyniSafe), findsWidgets);
        expect(find.byIcon(Icons.health_and_safety_rounded), findsNothing);
        // El símbolo queda a la izquierda del título.
        final simbolo = tester.getTopLeft(find.byType(SimboloAyniSafe).first);
        final titulo = tester.getTopLeft(find.text('¿Necesitas reportar?'));
        expect(simbolo.dx, lessThan(titulo.dx));
      },
    );

    testWidgets(
      'el símbolo es decorativo: el título, el texto y la acción siguen anunciándose',
      (tester) async {
        final h = tester.ensureSemantics();
        await montar(tester);
        expect(find.bySemanticsLabel('¿Necesitas reportar?'), findsOneWidget);
        expect(find.text('Reportar un incidente'), findsOneWidget);
        h.dispose();
      },
    );
  });
}
