import 'package:flutter/material.dart';

import '../../datos/contenido_repositorio.dart' as datos;
import '../servicios.dart';
import '../tema.dart';
import 'icono_servicio.dart';

/// Tarjeta de un contacto de emergencia: icono por servicio, nombre, institución, número en una
/// etiqueta y el botón «Llamar», que abre el marcador con el número cargado. No inicia la llamada
/// ni pide permisos.
class ContactoEmergenciaTarjeta extends StatelessWidget {
  const ContactoEmergenciaTarjeta({super.key, required this.contacto});

  final datos.ContactoEmergencia contacto;

  @override
  Widget build(BuildContext context) {
    final marcador = Servicios.of(context).marcador;
    final estilo = estiloServicio(
      servicioDeContacto(contacto.nombre, contacto.institucion),
    );
    final tema = Theme.of(context).textTheme;
    final boton = Semantics(
      button: true,
      label: 'Llamar a ${contacto.nombre}, número ${contacto.numero}',
      excludeSemantics: true,
      child: FilledButton.icon(
        key: Key('llamar-${contacto.numero}'),
        onPressed: () => marcador.abrir(contacto.numero),
        style: FilledButton.styleFrom(
          minimumSize: const Size(0, 44),
          padding: const EdgeInsets.symmetric(horizontal: Espaciado.s2),
        ),
        icon: const Icon(Icons.call_outlined, size: 20),
        label: const Text('Llamar'),
      ),
    );
    final datosContacto = Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Semantics(
          header: true,
          child: Text(contacto.nombre, style: tema.titleMedium),
        ),
        if (contacto.nombre != contacto.institucion)
          Text(
            contacto.institucion,
            style: const TextStyle(color: Colores.textoSecundario),
          ),
        const SizedBox(height: Espaciado.s1),
        Container(
          padding: const EdgeInsets.symmetric(
            horizontal: Espaciado.s1,
            vertical: 2,
          ),
          decoration: BoxDecoration(
            color: estilo.fondo,
            borderRadius: BorderRadius.circular(Radios.control),
          ),
          child: Text(
            contacto.numero,
            style: tema.labelLarge?.copyWith(
              color: Colores.cabecera,
              fontWeight: FontWeight.w700,
            ),
          ),
        ),
      ],
    );
    final icono = CuadroIcono(
      icono: estilo.icono,
      color: estilo.color,
      fondo: estilo.fondo,
      imagen: estilo.imagen,
    );
    // Con texto muy grande el botón baja bajo los datos para no desbordar.
    final ampliado = MediaQuery.textScalerOf(context).scale(16) > 24;
    return Card(
      margin: EdgeInsets.zero,
      child: Padding(
        padding: const EdgeInsets.symmetric(
          horizontal: Espaciado.s2,
          vertical: Espaciado.s1 + 4,
        ),
        child: ampliado
            ? Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      icono,
                      const SizedBox(width: Espaciado.s2),
                      Expanded(child: datosContacto),
                    ],
                  ),
                  const SizedBox(height: Espaciado.s1),
                  Align(alignment: Alignment.centerRight, child: boton),
                ],
              )
            : Row(
                children: [
                  icono,
                  const SizedBox(width: Espaciado.s2),
                  Expanded(child: datosContacto),
                  const SizedBox(width: Espaciado.s1),
                  boton,
                ],
              ),
      ),
    );
  }
}
