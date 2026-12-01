import 'package:ayni_safe/datos/incidentes_repositorio.dart';
import 'package:ayni_safe/presentacion/pantallas/seguimiento_pantallas.dart';
import 'package:flutter_test/flutter_test.dart';

import 'dobles.dart';

/// Consolidación 10: el detalle del autor de un descarte vencido llega sin
/// descripción y con `contenidoEliminado`; la app lo indica en lugar de fallar.
Map<String, Object?> detalle({
  required Object? descripcion,
  bool? contenidoEliminado,
}) => {
  'referencia': 'INC-7K3M9-Q2TXA',
  'categoria': {'id': 'robo', 'nombre': 'Robo'},
  'estado': 'CERRADO',
  'recibidoEn': '2026-11-26T15:00:01.123Z',
  'institucionResponsable': {
    'estado': 'asignada',
    'institucion': {'id': 'pnp', 'nombre': 'PNP'},
  },
  'actuaciones': const [],
  'cierre': {
    'resultado': 'DESCARTADO',
    'resumenCiudadano': '[Eliminado por plazo de conservación]',
  },
  'coordinacion': null,
  'descripcion': descripcion,
  'contenidoEliminado': ?contenidoEliminado,
  'ocurrencia': {'modo': 'ahora', 'instante': '2026-11-26T14:59:00Z'},
  'territorio': {'estado': 'pendiente', 'motivo': 'sin_cartografia'},
};

void main() {
  test(
    'el detalle vaciado se interpreta con el texto de contenido eliminado',
    () {
      final d = DetalleIncidente.desdeJson(
        detalle(descripcion: null, contenidoEliminado: true),
      );
      expect(d, isNotNull);
      expect(d!.contenidoEliminado, isTrue);
      expect(d.descripcion, textoContenidoEliminado);
    },
  );

  test('una descripción ausente sin la indicación sigue siendo inválida', () {
    expect(DetalleIncidente.desdeJson(detalle(descripcion: null)), isNull);
  });

  test('un detalle normal conserva su descripción', () {
    final d = DetalleIncidente.desdeJson(
      detalle(
        descripcion: 'Me arrebataron el celular',
        contenidoEliminado: false,
      ),
    );
    expect(d!.contenidoEliminado, isFalse);
    expect(d.descripcion, 'Me arrebataron el celular');
  });

  testWidgets(
    'Mis reportes muestra «Contenido eliminado por plazo de conservación»',
    (tester) async {
      final api = ApiFalsa()
        ..siempre(
          () => respuestaJson(
            200,
            detalle(descripcion: null, contenidoEliminado: true),
          ),
        );
      await tester.pumpWidget(
        conTema(
          DetalleIncidentePantalla(
            repositorio: api.incidentes,
            referencia: 'INC-7K3M9-Q2TXA',
            obtenerToken: () => 'tok',
            cuandoSesionInvalida: () {},
          ),
        ),
      );
      await tester.pumpAndSettle();
      final texto = find.text('Contenido eliminado por plazo de conservación');
      await tester.ensureVisible(texto);
      expect(texto, findsOneWidget);
    },
  );
}
