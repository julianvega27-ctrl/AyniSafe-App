import 'package:flutter/material.dart';

import '../tema.dart';

/// Símbolo propio de AyniSafe (`assets/logo.png`) en un contenedor blanco, como en la cabecera del
/// Drawer (DESIGN.md, «Logotipo»). Decorativo: el nombre siempre va escrito junto a él.
class SimboloAyniSafe extends StatelessWidget {
  const SimboloAyniSafe({super.key, this.tamano = 56});

  final double tamano;

  @override
  Widget build(BuildContext context) {
    return ExcludeSemantics(
      child: Container(
        width: tamano,
        height: tamano,
        decoration: BoxDecoration(
          color: Colors.white,
          borderRadius: BorderRadius.circular(Radios.control),
          border: Border.all(color: Colores.bordeContenedor),
        ),
        child: Image.asset('assets/logo.png'),
      ),
    );
  }
}

/// Marca de las pantallas de acceso: el símbolo con «AyniSafe» escrito al lado, sobre el título
/// (`EstructuraPantalla.conMarca`). El texto sí se anuncia; el símbolo no.
class MarcaAyniSafe extends StatelessWidget {
  const MarcaAyniSafe({super.key});

  @override
  Widget build(BuildContext context) {
    return Row(
      mainAxisSize: MainAxisSize.min,
      mainAxisAlignment: MainAxisAlignment.center,
      children: [
        const SimboloAyniSafe(),
        const SizedBox(width: Espaciado.s1 + 4),
        Flexible(
          child: Text(
            'AyniSafe',
            style: Theme.of(context).textTheme.headlineSmall?.copyWith(
              fontWeight: FontWeight.w800,
              color: Colores.cabecera,
            ),
          ),
        ),
      ],
    );
  }
}

/// Banda de marca de los formularios: símbolo, «AyniSafe» y el eslogan sobre el paisaje decorativo
/// (`assets/portada`), que se funde con el blanco hacia la izquierda para no restar legibilidad.
class BannerMarca extends StatelessWidget {
  const BannerMarca({super.key, this.lema = 'Cuidarnos es tarea de todos'});

  final String lema;

  @override
  Widget build(BuildContext context) {
    final tema = Theme.of(context).textTheme;
    return ClipRRect(
      borderRadius: BorderRadius.circular(Radios.tarjeta),
      child: Container(
        constraints: const BoxConstraints(minHeight: 88),
        decoration: const BoxDecoration(color: Colores.seleccion),
        child: Stack(
          children: [
            Positioned.fill(
              child: ExcludeSemantics(
                child: Image.asset(
                  'assets/portada/paisaje.webp',
                  fit: BoxFit.cover,
                  alignment: Alignment.centerRight,
                  errorBuilder: (_, _, _) => const SizedBox.shrink(),
                ),
              ),
            ),
            Positioned.fill(
              child: DecoratedBox(
                decoration: BoxDecoration(
                  gradient: LinearGradient(
                    colors: [
                      Colors.white.withValues(alpha: .96),
                      Colors.white.withValues(alpha: .85),
                      Colors.white.withValues(alpha: 0),
                    ],
                    stops: const [0, .55, 1],
                  ),
                ),
              ),
            ),
            Padding(
              padding: const EdgeInsets.all(Espaciado.s2),
              child: Row(
                children: [
                  const SimboloAyniSafe(tamano: 52),
                  const SizedBox(width: Espaciado.s1 + 4),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          'AyniSafe',
                          style: tema.titleLarge?.copyWith(
                            fontWeight: FontWeight.w800,
                            color: Colores.cabecera,
                          ),
                        ),
                        Text(
                          lema,
                          style: tema.bodyMedium?.copyWith(
                            color: Colores.textoSecundario,
                          ),
                        ),
                      ],
                    ),
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}
