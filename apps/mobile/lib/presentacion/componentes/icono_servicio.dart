import 'package:flutter/material.dart';

import '../tema.dart';
import 'icono_app.dart';
import 'icono_categoria.dart';

/// Tipo de servicio de un contacto de emergencia, decidido por palabras clave del nombre de la
/// institución (el catálogo no trae el tipo). Sin coincidencia, `otro` (teléfono).
enum ServicioContacto { policia, bomberos, salud, defensaCivil, otro }

String _normalizar(String texto) {
  const de = 'áàäâéèëêíìïîóòöôúùüûñ';
  const a = 'aaaaeeeeiiiioooouuuun';
  final b = StringBuffer();
  for (final c in texto.toLowerCase().split('')) {
    final i = de.indexOf(c);
    b.write(i == -1 ? c : a[i]);
  }
  return b.toString();
}

ServicioContacto servicioDeContacto(String nombre, [String? institucion]) {
  final t = _normalizar('$nombre ${institucion ?? ''}');
  bool tiene(List<String> claves) => claves.any(t.contains);
  if (tiene(['policia', 'pnp'])) return ServicioContacto.policia;
  if (tiene(['bombero'])) return ServicioContacto.bomberos;
  if (tiene(['samu', 'medic', 'salud', 'essalud', 'ambulancia'])) {
    return ServicioContacto.salud;
  }
  if (tiene(['defensa civil', 'indeci'])) return ServicioContacto.defensaCivil;
  return ServicioContacto.otro;
}

/// Icono genérico (nunca un logotipo oficial) y color de cada servicio, solo con colores de
/// `Colores` (DESIGN.md, «icono por servicio»).
({IconData icono, Color color, Color fondo, String imagen}) estiloServicio(
  ServicioContacto s,
) => switch (s) {
  ServicioContacto.policia => (
    icono: Icons.verified_user_outlined,
    color: Colores.acentoMapa,
    fondo: tinte(Colores.acentoMapa),
    imagen: 'svc-policia',
  ),
  ServicioContacto.bomberos => (
    icono: Icons.local_fire_department_outlined,
    color: Colores.error,
    fondo: Colores.fondoError,
    imagen: 'svc-bomberos',
  ),
  ServicioContacto.salud => (
    icono: Icons.medical_services_outlined,
    color: Colores.exito,
    fondo: Colores.fondoExito,
    imagen: 'svc-samu',
  ),
  ServicioContacto.defensaCivil => (
    icono: Icons.warning_amber_rounded,
    color: Colores.acentoAyuda,
    fondo: tinte(Colores.acentoAyuda),
    imagen: 'svc-defensa-civil',
  ),
  ServicioContacto.otro => (
    icono: Icons.call_outlined,
    color: Colores.principal,
    fondo: tinte(Colores.principal),
    imagen: 'svc-otro',
  ),
};

/// Cuadro redondeado con el icono del servicio. Decorativo: el nombre siempre va escrito.
class CuadroIcono extends StatelessWidget {
  const CuadroIcono({
    super.key,
    required this.icono,
    required this.color,
    required this.fondo,
    this.tamano = 48,
    this.imagen,
  });

  /// Nombre del icono ilustrado de `assets/iconos`; sin archivo se usa `icono`.
  final String? imagen;

  final IconData icono;
  final Color color;
  final Color fondo;
  final double tamano;

  @override
  Widget build(BuildContext context) {
    return ExcludeSemantics(
      child: Container(
        width: tamano,
        height: tamano,
        decoration: BoxDecoration(
          color: fondo,
          borderRadius: BorderRadius.circular(Radios.control),
        ),
        child: imagen == null
            ? Icon(icono, color: color, size: tamano * .5)
            : IconoApp(
                imagen!,
                respaldo: icono,
                tamano: tamano * .62,
                color: color,
              ),
      ),
    );
  }
}

/// Tono de cada categoría de incidente para el cuadro de su icono (solo colores de `Colores`).
({IconData icono, Color color, Color fondo, String imagen}) estiloCategoria(
  String? id,
) {
  final color = switch (id) {
    'incendio' || 'deslizamiento' => Colores.acentoAyuda,
    'accidente-transito' || 'inundacion' || 'agresion' => Colores.acentoMapa,
    'emergencia-medica' || 'robo' => Colores.exito,
    'danos-sismo' || 'vandalismo' || 'acoso' => Colores.acentoAlertas,
    'otra-emergencia' || 'asalto' || 'pelea' || 'violencia' => Colores.error,
    'actividad-sospechosa' => Colores.aviso,
    _ => Colores.principal,
  };
  return (
    icono: iconoCategoria(id),
    color: color,
    fondo: tinte(color),
    imagen: 'cat-${id ?? 'otro'}',
  );
}
