import 'package:flutter/material.dart';

import '../pantallas/contenido_publico_pantalla.dart';
import '../tema.dart';

/// Accesos a información pública (sin sesión): privacidad y contactos de emergencia.
class EnlacesPublicos extends StatelessWidget {
  const EnlacesPublicos({super.key});

  void _abrir(BuildContext context, SeccionPublica seccion) {
    Navigator.of(context).push<void>(
      MaterialPageRoute<void>(
        builder: (_) => ContenidoPublicoPantalla(seccion: seccion),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    Widget enlace(IconData icono, String texto, SeccionPublica seccion) =>
        TextButton(
          onPressed: () => _abrir(context, seccion),
          child: Row(
            mainAxisSize: MainAxisSize.min,
            children: [
              ExcludeSemantics(child: Icon(icono, size: 20)),
              const SizedBox(width: 6),
              Flexible(child: Text(texto)),
            ],
          ),
        );
    return Wrap(
      alignment: WrapAlignment.center,
      crossAxisAlignment: WrapCrossAlignment.center,
      spacing: Espaciado.s1,
      runSpacing: Espaciado.s1,
      children: [
        enlace(Icons.shield_outlined, 'Privacidad', SeccionPublica.privacidad),
        const ExcludeSemantics(
          child: SizedBox(height: 24, child: VerticalDivider(width: 1)),
        ),
        enlace(
          Icons.phone_outlined,
          'Contactos de emergencia',
          SeccionPublica.contactos,
        ),
      ],
    );
  }
}
