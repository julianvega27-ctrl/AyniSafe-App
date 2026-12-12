import 'package:flutter/material.dart';

/// Icono ilustrado de la app: busca `assets/iconos/<nombre>.png` (ver `assets/iconos/LEEME.md`) y,
/// si el archivo aún no existe, dibuja el icono Material de respaldo. Así se pueden ir añadiendo
/// los iconos generados sin tocar el código. Decorativo: el texto siempre acompaña.
class IconoApp extends StatelessWidget {
  const IconoApp(
    this.nombre, {
    super.key,
    required this.respaldo,
    this.tamano = 28,
    this.color,
  });

  final String nombre;
  final IconData respaldo;
  final double tamano;
  final Color? color;

  @override
  Widget build(BuildContext context) => ExcludeSemantics(
    child: Image.asset(
      'assets/iconos/$nombre.png',
      width: tamano,
      height: tamano,
      fit: BoxFit.contain,
      errorBuilder: (_, _, _) => Icon(respaldo, size: tamano, color: color),
    ),
  );
}
