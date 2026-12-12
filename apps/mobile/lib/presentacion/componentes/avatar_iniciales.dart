import 'package:flutter/material.dart';

import '../tema.dart';

/// Iniciales del nombre: la primera letra de las dos primeras palabras, en mayúscula. Una sola
/// palabra da una inicial; un nombre vacío da una cadena vacía.
String iniciales(String? nombre) {
  final palabras = (nombre ?? '')
      .trim()
      .split(RegExp(r'\s+'))
      .where((p) => p.isNotEmpty)
      .toList();
  return palabras
      .take(2)
      .map((p) => String.fromCharCode(p.runes.first).toUpperCase())
      .join();
}

/// Avatar con las iniciales del nombre (sin imagen subida). Decorativo: el nombre ya está escrito.
class AvatarIniciales extends StatelessWidget {
  const AvatarIniciales({super.key, required this.nombre, this.tamano = 64});

  final String? nombre;
  final double tamano;

  @override
  Widget build(BuildContext context) {
    final letras = iniciales(nombre);
    return ExcludeSemantics(
      child: Container(
        width: tamano,
        height: tamano,
        alignment: Alignment.center,
        decoration: const BoxDecoration(
          color: Colores.seleccion,
          shape: BoxShape.circle,
        ),
        child: letras.isEmpty
            ? Icon(Icons.person, color: Colores.principal, size: tamano * .55)
            : Text(
                letras,
                style: TextStyle(
                  color: Colores.principal,
                  fontWeight: FontWeight.w800,
                  fontSize: tamano * .36,
                ),
              ),
      ),
    );
  }
}
