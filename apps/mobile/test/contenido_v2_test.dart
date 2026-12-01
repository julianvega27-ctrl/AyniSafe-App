import 'package:ayni_safe/datos/contenido_repositorio.dart';
import 'package:flutter_test/flutter_test.dart';

import 'dobles.dart';

void main() {
  test('el contenido v2 con la sección «piloto» se interpreta sin errores y la app no la usa', () {
    final json = contenidoJson();
    expect(json['version'], 2);
    expect(json['piloto'], {'estado': 'pendiente'});

    final contenido = ContenidoPublico.desdeJson(json);
    expect(contenido, isNotNull);
    expect(contenido!.appAprobada, isTrue);
    expect(contenido.desarrolladoresAprobados, isTrue);
    expect(contenido.privacidadAprobada, isTrue);
    expect(contenido.contactosAprobados, isFalse);
    expect(contenido.contactos, isEmpty);
  });

  // portada-pasos-emergencia (v6): la sección «guia» es de la portada web; la app la ignora y sigue
  // mostrando «Cómo funciona» desde app.funcionamiento.
  test('el contenido v6 con «guia» aprobada se interpreta y conserva el funcionamiento', () {
    final base = contenidoJson();
    final json = {
      ...base,
      'version': 6,
      'guia': {
        'estado': 'aprobado',
        'aviso': 'AyniSafe no despacha emergencias.',
        'pasos': [
          for (var n = 1; n <= 4; n++) {'titulo': 'Paso $n', 'texto': 'Texto $n'},
        ],
        'notaPiloto': 'Nota del piloto',
      },
    };
    final contenido = ContenidoPublico.desdeJson(json);
    expect(contenido, isNotNull);
    expect(contenido!.appAprobada, isTrue);
    expect(contenido.funcionamiento, (base['app'] as Map)['funcionamiento']);
  });

  test('una clave desconocida de primer nivel no invalida el contenido', () {
    final json = {...contenidoJson(), 'seccionFutura': {'estado': 'pendiente'}};
    expect(ContenidoPublico.desdeJson(json), isNotNull);
  });
}
