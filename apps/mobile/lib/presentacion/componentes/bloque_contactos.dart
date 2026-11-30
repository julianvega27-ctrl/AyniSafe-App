import 'package:flutter/material.dart';

import '../../aplicacion/aviso.dart';
import '../../datos/contenido_repositorio.dart';
import '../tema.dart';
import 'contacto_emergencia.dart';
import 'mensaje_accesible.dart';

/// Texto cuando no hay contactos aprobados: no se inventan números.
const String textoContactosNoDisponibles =
    'Los contactos de emergencia aún no están disponibles en esta versión de la app. '
    'AyniSafe no despacha emergencias: en una situación urgente comunícate con los '
    'servicios de emergencia de tu localidad.';

const String textoNoDespacha =
    'AyniSafe no despacha emergencias: en una situación urgente comunícate con '
    'los servicios de emergencia de tu localidad.';

/// Grupos en el orden que ya trae la API: todo el piloto primero y luego cada distrito.
List<({String cobertura, List<ContactoEmergencia> contactos})> agruparContactos(
  List<ContactoEmergencia> lista,
) {
  final grupos = <({String cobertura, List<ContactoEmergencia> contactos})>[];
  for (final c in lista) {
    final i = grupos.indexWhere((g) => g.cobertura == c.cobertura);
    if (i == -1) {
      grupos.add((cobertura: c.cobertura, contactos: [c]));
    } else {
      grupos[i].contactos.add(c);
    }
  }
  return grupos;
}

/// Contactos de emergencia aprobados, agrupados por cobertura, o el aviso de que aún no los hay.
class BloqueContactos extends StatelessWidget {
  const BloqueContactos({super.key, required this.contenido});

  final ContenidoPublico contenido;

  @override
  Widget build(BuildContext context) {
    if (!contenido.contactosAprobados || contenido.contactos.isEmpty) {
      return const MensajeAccesible(
        aviso: Aviso(TipoAviso.info, textoContactosNoDisponibles),
      );
    }
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        for (final grupo in agruparContactos(contenido.contactos)) ...[
          Semantics(
            header: true,
            child: Padding(
              padding: const EdgeInsets.only(top: Espaciado.s1, bottom: Espaciado.s1),
              child: Text(
                grupo.cobertura,
                style: Theme.of(context).textTheme.titleSmall,
              ),
            ),
          ),
          for (final contacto in grupo.contactos) ...[
            ContactoEmergenciaTarjeta(contacto: contacto),
            const SizedBox(height: Espaciado.s1),
          ],
        ],
        const Text(
          textoNoDespacha,
          style: TextStyle(color: Colores.textoSecundario),
        ),
      ],
    );
  }
}
