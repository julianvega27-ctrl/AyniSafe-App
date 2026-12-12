import 'package:flutter/material.dart';

import '../../aplicacion/aviso.dart';
import '../../datos/contenido_repositorio.dart';
import '../tema.dart';
import 'contacto_emergencia.dart';
import 'mensaje_accesible.dart';

/// Texto cuando no hay contactos aprobados: no se inventan números.
const String textoContactosNoDisponibles =
    'Los contactos aún no están disponibles. AyniSafe no despacha emergencias: '
    'comunícate con los servicios de emergencia de tu localidad.';

const String textoNoDespacha = 'AyniSafe no despacha emergencias.';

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
  const BloqueContactos({
    super.key,
    required this.contenido,
    this.conAlerta = false,
  });

  final ContenidoPublico contenido;

  /// Tarjeta «¿Estás en una emergencia?» (sin números escritos a mano); solo con contactos aprobados.
  final bool conAlerta;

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
        if (conAlerta) ...const [
          _AlertaEmergencia(),
          SizedBox(height: Espaciado.s1),
        ],
        for (final grupo in agruparContactos(contenido.contactos)) ...[
          Semantics(
            header: true,
            child: Padding(
              padding: const EdgeInsets.only(
                top: Espaciado.s1,
                bottom: Espaciado.s1,
              ),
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
        const Row(
          children: [
            ExcludeSemantics(
              child: Icon(
                Icons.info_outline,
                size: 18,
                color: Colores.textoSecundario,
              ),
            ),
            SizedBox(width: Espaciado.s1),
            Expanded(
              child: Text(
                textoNoDespacha,
                style: TextStyle(color: Colores.textoSecundario),
              ),
            ),
          ],
        ),
      ],
    );
  }
}

class _AlertaEmergencia extends StatelessWidget {
  const _AlertaEmergencia();

  @override
  Widget build(BuildContext context) => Container(
    padding: const EdgeInsets.all(Espaciado.s2),
    decoration: BoxDecoration(
      color: Colores.fondoError,
      border: Border.all(color: Colores.error),
      borderRadius: BorderRadius.circular(Radios.control),
    ),
    child: Row(
      children: [
        const ExcludeSemantics(
          child: Icon(
            Icons.notifications_active_outlined,
            color: Colores.error,
          ),
        ),
        const SizedBox(width: Espaciado.s2),
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                '¿Estás en una emergencia?',
                style: Theme.of(context).textTheme.titleMedium?.copyWith(
                  color: Colores.error,
                  fontWeight: FontWeight.w800,
                ),
              ),
              const Text('Llama al servicio correspondiente.'),
            ],
          ),
        ),
      ],
    ),
  );
}
