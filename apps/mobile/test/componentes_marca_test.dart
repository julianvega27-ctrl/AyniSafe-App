import 'package:ayni_safe/presentacion/componentes/avatar_iniciales.dart';
import 'package:ayni_safe/presentacion/componentes/estructura_pantalla.dart';
import 'package:ayni_safe/presentacion/componentes/icono_servicio.dart';
import 'package:ayni_safe/presentacion/componentes/marca_ayni_safe.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'contraste_test.dart' show contraste;
import 'dobles.dart';

void main() {
  group('iniciales', () {
    test('dos o más palabras: primeras letras de las dos primeras', () {
      expect(iniciales('Anthony Vega'), 'AV');
      expect(iniciales('María del Carmen Quispe'), 'MD');
    });
    test('una palabra, vacío y nulo', () {
      expect(iniciales('Rosa'), 'R');
      expect(iniciales(''), '');
      expect(iniciales('   '), '');
      expect(iniciales(null), '');
    });
    test('acentos, minúsculas y espacios de más', () {
      expect(iniciales('  ángel   ñañez '), 'ÁÑ');
    });
    testWidgets('sin nombre muestra un icono de persona y es decorativo', (
      tester,
    ) async {
      await tester.pumpWidget(
        conTema(const Scaffold(body: AvatarIniciales(nombre: ''))),
      );
      expect(find.byIcon(Icons.person), findsOneWidget);
      await tester.pumpWidget(
        conTema(const Scaffold(body: AvatarIniciales(nombre: 'Anthony Vega'))),
      );
      expect(find.text('AV'), findsOneWidget);
      final semantica = tester.getSemantics(find.byType(AvatarIniciales));
      expect(semantica.label, isEmpty);
    });
  });

  group('servicioDeContacto', () {
    test('cada palabra clave', () {
      expect(
        servicioDeContacto('Policía Nacional del Perú'),
        ServicioContacto.policia,
      );
      expect(servicioDeContacto('PNP'), ServicioContacto.policia);
      expect(
        servicioDeContacto('Cuerpo General de Bomberos'),
        ServicioContacto.bomberos,
      );
      expect(
        servicioDeContacto('SAMU (urgencias médicas)'),
        ServicioContacto.salud,
      );
      expect(
        servicioDeContacto('Defensa Civil (INDECI)'),
        ServicioContacto.defensaCivil,
      );
    });
    test('sin coincidencia cae a teléfono', () {
      expect(servicioDeContacto('Serenazgo'), ServicioContacto.otro);
      expect(servicioDeContacto(''), ServicioContacto.otro);
    });
    test('normaliza acentos y mayúsculas, y usa la institución', () {
      expect(servicioDeContacto('POLICIA'), ServicioContacto.policia);
      expect(
        servicioDeContacto('Línea 1', 'Cuerpo de Bomberos'),
        ServicioContacto.bomberos,
      );
    });
    test('contraste de cada icono sobre su fondo suave (≥ 3:1)', () {
      for (final s in ServicioContacto.values) {
        final e = estiloServicio(s);
        expect(
          contraste(e.color, e.fondo),
          greaterThanOrEqualTo(3.0),
          reason: s.name,
        );
      }
    });
  });

  group('marca en las pantallas de acceso', () {
    testWidgets('conMarca muestra el símbolo y «AyniSafe» sobre el título', (
      tester,
    ) async {
      await tester.pumpWidget(
        conTema(
          const EstructuraPantalla(
            titulo: 'Inicia sesión',
            conMarca: true,
            hijos: [Text('contenido')],
          ),
        ),
      );
      expect(find.byType(SimboloAyniSafe), findsOneWidget);
      expect(find.text('AyniSafe'), findsOneWidget);
      expect(
        tester.getTopLeft(find.text('AyniSafe')).dy,
        lessThan(tester.getTopLeft(find.text('Inicia sesión')).dy),
      );
    });

    testWidgets('sin conMarca no aparece', (tester) async {
      await tester.pumpWidget(
        conTema(const EstructuraPantalla(titulo: 'Perfil', hijos: [Text('x')])),
      );
      expect(find.byType(SimboloAyniSafe), findsNothing);
    });

    testWidgets('con texto al 200 % en pantalla estrecha no desborda', (
      tester,
    ) async {
      tester.view.physicalSize = const Size(320, 640);
      tester.view.devicePixelRatio = 1;
      addTearDown(tester.view.reset);
      await tester.pumpWidget(
        MediaQuery(
          data: const MediaQueryData(
            size: Size(320, 640),
            textScaler: TextScaler.linear(2),
          ),
          child: conTema(
            const EstructuraPantalla(
              titulo: 'Crea tu cuenta',
              conMarca: true,
              hijos: [Text('contenido')],
            ),
          ),
        ),
      );
      expect(tester.takeException(), isNull);
      expect(find.text('AyniSafe'), findsOneWidget);
    });

    testWidgets('el símbolo no se anuncia, el nombre sí', (tester) async {
      final h = tester.ensureSemantics();
      await tester.pumpWidget(
        conTema(
          const EstructuraPantalla(
            titulo: 'Inicia sesión',
            conMarca: true,
            hijos: [],
          ),
        ),
      );
      expect(find.bySemanticsLabel('AyniSafe'), findsOneWidget);
      h.dispose();
    });
  });
}
