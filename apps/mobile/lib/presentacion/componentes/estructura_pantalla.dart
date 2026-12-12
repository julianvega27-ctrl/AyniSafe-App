import 'package:flutter/material.dart';

import '../tema.dart';
import 'marca_ayni_safe.dart';

/// Estructura común: contenido desplazable (para texto ampliado al 200 %), ancho máximo
/// cómodo y margen lateral de 16.
///
/// Usa un desplazamiento simple con todo el contenido construido (no una lista perezosa):
/// así ningún campo ni botón desaparece del árbol al quedar fuera de pantalla, los campos no
/// pierden el foco al desplazarse y los lectores de pantalla pueden recorrerlo completo.
class EstructuraPantalla extends StatelessWidget {
  const EstructuraPantalla({
    super.key,
    required this.titulo,
    required this.hijos,
    this.conBarra = false,
    this.conMarca = false,
  });

  final String titulo;
  final List<Widget> hijos;

  /// Muestra una barra superior con el título y el botón de retorno (pantallas secundarias).
  final bool conBarra;

  /// Muestra el símbolo de AyniSafe con su nombre escrito sobre el título (pantallas de acceso).
  final bool conMarca;

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: conBarra ? AppBar(title: Text(titulo)) : null,
      body: SafeArea(
        child: SingleChildScrollView(
          padding: const EdgeInsets.all(
            Espaciado.s3,
          ), // ListView(padding: 24) del origen
          child: Align(
            alignment: Alignment.topCenter,
            child: ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 520),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  if (conMarca) ...[
                    const MarcaAyniSafe(),
                    const SizedBox(height: Espaciado.s2),
                  ],
                  if (!conBarra) ...[
                    Semantics(
                      header: true,
                      child: Text(
                        titulo,
                        style: Theme.of(context).textTheme.headlineMedium,
                      ),
                    ),
                    const SizedBox(height: 12),
                  ],
                  ...hijos,
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}
