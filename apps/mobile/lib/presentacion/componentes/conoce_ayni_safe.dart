import 'package:flutter/material.dart';

import '../../aplicacion/aviso.dart';
import '../../datos/contenido_repositorio.dart';
import '../pantallas/contenido_publico_pantalla.dart';
import '../tema.dart';
import 'icono_servicio.dart';
import 'marca_ayni_safe.dart';
import 'mensaje_accesible.dart';

/// Contenido de «Conoce AyniSafe»: banner con el símbolo propio y el paisaje decorativo, tarjetas
/// con el contenido público aprobado y enlaces a Privacidad y Desarrolladores. Con un contenido
/// anterior (sin estructura) muestra «Finalidad» y «Cómo funciona» con los textos previos, y sin
/// aprobación declara que la información aún no está disponible: nunca texto supuesto.
class ConoceAyniSafe extends StatelessWidget {
  const ConoceAyniSafe({
    super.key,
    required this.contenido,
    this.conBanner = true,
    this.conEnlaces = true,
  });

  final ContenidoPublico contenido;
  final bool conBanner;
  final bool conEnlaces;

  @override
  Widget build(BuildContext context) {
    final c = contenido;
    final textoSimple =
        c.appAprobada && c.finalidad != null && c.funcionamiento != null;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        if (conBanner) ...[
          const _Banner(),
          const SizedBox(height: Espaciado.s2),
        ],
        if (c.appEstructurada) ...[
          _Tarjeta(
            titulo: 'Finalidad',
            icono: Icons.flag_outlined,
            hijo: Text(c.finalidad!),
          ),
          _Tarjeta(
            titulo: '¿Cómo funciona?',
            icono: Icons.route_outlined,
            hijo: _Pasos(pasos: c.pasos),
          ),
          _Tarjeta(
            titulo: '¿A quién se dirige?',
            icono: Icons.account_balance_outlined,
            hijo: Text(c.destinatario!),
          ),
          _Tarjeta(
            titulo: '¿Qué verás en el mapa?',
            icono: Icons.map_outlined,
            hijo: Text(c.mapa!),
          ),
          _Importante(vinetas: c.importante),
        ] else if (textoSimple) ...[
          _Tarjeta(
            titulo: 'Finalidad',
            icono: Icons.flag_outlined,
            hijo: Text(c.finalidad!),
          ),
          _Tarjeta(
            titulo: 'Cómo funciona',
            icono: Icons.route_outlined,
            hijo: Text(c.funcionamiento!),
          ),
        ] else
          const MensajeAccesible(
            aviso: Aviso(
              TipoAviso.info,
              'La información sobre AyniSafe aún no está disponible en esta versión de la app.',
            ),
          ),
        if (conEnlaces) ...[
          _Enlace(
            icono: Icons.lock_outline,
            titulo: 'Privacidad',
            descripcion: c.enlacePrivacidad,
            seccion: SeccionPublica.privacidad,
          ),
          _Enlace(
            icono: Icons.groups_outlined,
            titulo: 'Desarrolladores',
            descripcion: c.enlaceDesarrolladores,
            seccion: SeccionPublica.desarrolladores,
          ),
        ],
      ],
    );
  }
}

/// Pasos del flujo: en cuadrícula de dos columnas, o en lista con texto muy grande o pantalla estrecha.
class _Pasos extends StatelessWidget {
  const _Pasos({required this.pasos});

  final List<PasoApp> pasos;

  @override
  Widget build(BuildContext context) => LayoutBuilder(
    builder: (context, caja) {
      final cuadricula =
          caja.maxWidth >= 280 &&
          MediaQuery.textScalerOf(context).scale(16) <= 20;
      final ancho = cuadricula
          ? (caja.maxWidth - Espaciado.s2) / 2
          : caja.maxWidth;
      return Wrap(
        spacing: Espaciado.s2,
        runSpacing: Espaciado.s2,
        children: [
          for (final (i, p) in pasos.indexed)
            SizedBox(
              width: ancho,
              child: Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  ExcludeSemantics(
                    child: CircleAvatar(
                      radius: 14,
                      backgroundColor: Colores.seleccion,
                      foregroundColor: Colores.principal,
                      child: Text('${i + 1}'),
                    ),
                  ),
                  const SizedBox(width: Espaciado.s1),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          '${i + 1}. ${p.titulo}',
                          style: const TextStyle(fontWeight: FontWeight.w700),
                        ),
                        Text(p.texto),
                      ],
                    ),
                  ),
                ],
              ),
            ),
        ],
      );
    },
  );
}

class _Banner extends StatelessWidget {
  const _Banner();

  @override
  Widget build(BuildContext context) => ClipRRect(
    borderRadius: BorderRadius.circular(Radios.tarjeta),
    child: SizedBox(
      height: 160,
      child: Stack(
        fit: StackFit.expand,
        children: [
          // Imagen ilustrativa generada con IA, decorativa y reemplazable (assets/portada).
          ExcludeSemantics(
            child: Image.asset(
              'assets/portada/paisaje.webp',
              fit: BoxFit.cover,
              errorBuilder: (_, _, _) =>
                  const ColoredBox(color: Colores.seleccion),
            ),
          ),
          Center(
            child: Container(
              padding: const EdgeInsets.symmetric(
                horizontal: Espaciado.s2,
                vertical: Espaciado.s1,
              ),
              decoration: BoxDecoration(
                color: Colors.white.withValues(alpha: .92),
                borderRadius: BorderRadius.circular(Radios.control),
              ),
              child: const FittedBox(
                fit: BoxFit.scaleDown,
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    MarcaAyniSafe(),
                    Text(
                      'Cuidarnos es tarea de todos',
                      style: TextStyle(color: Colores.textoSecundario),
                    ),
                  ],
                ),
              ),
            ),
          ),
        ],
      ),
    ),
  );
}

class _Tarjeta extends StatelessWidget {
  const _Tarjeta({
    required this.titulo,
    required this.icono,
    required this.hijo,
  });

  final String titulo;
  final IconData icono;
  final Widget hijo;

  @override
  Widget build(BuildContext context) => Card(
    margin: const EdgeInsets.only(bottom: Espaciado.s1),
    child: Padding(
      padding: const EdgeInsets.all(Espaciado.s2),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              CuadroIcono(
                icono: icono,
                color: Colores.principal,
                fondo: Colores.seleccion,
                tamano: 36,
              ),
              const SizedBox(width: Espaciado.s1 + 4),
              Expanded(
                child: Semantics(
                  header: true,
                  child: Text(
                    titulo,
                    style: Theme.of(context).textTheme.titleMedium,
                  ),
                ),
              ),
            ],
          ),
          const SizedBox(height: Espaciado.s1),
          hijo,
        ],
      ),
    ),
  );
}

class _Importante extends StatelessWidget {
  const _Importante({required this.vinetas});

  final List<String> vinetas;

  @override
  Widget build(BuildContext context) => Container(
    margin: const EdgeInsets.only(bottom: Espaciado.s1),
    padding: const EdgeInsets.all(Espaciado.s2),
    decoration: BoxDecoration(
      color: Colores.fondoAviso,
      border: Border.all(color: Colores.aviso),
      borderRadius: BorderRadius.circular(Radios.control),
    ),
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Row(
          children: [
            const ExcludeSemantics(
              child: Icon(Icons.info_outline, color: Colores.aviso),
            ),
            const SizedBox(width: Espaciado.s1),
            Expanded(
              child: Semantics(
                header: true,
                child: Text(
                  'Importante',
                  style: Theme.of(context).textTheme.titleMedium?.copyWith(
                    color: Colores.aviso,
                    fontWeight: FontWeight.w800,
                  ),
                ),
              ),
            ),
          ],
        ),
        const SizedBox(height: Espaciado.s1),
        for (final v in vinetas)
          Padding(
            padding: const EdgeInsets.only(bottom: 4),
            child: Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                const ExcludeSemantics(child: Text('•  ')),
                Expanded(child: Text(v)),
              ],
            ),
          ),
      ],
    ),
  );
}

class _Enlace extends StatelessWidget {
  const _Enlace({
    required this.icono,
    required this.titulo,
    required this.descripcion,
    required this.seccion,
  });

  final IconData icono;
  final String titulo;
  final String? descripcion;
  final SeccionPublica seccion;

  @override
  Widget build(BuildContext context) => Card(
    margin: const EdgeInsets.only(bottom: Espaciado.s1),
    child: ListTile(
      leading: Icon(icono, color: Colores.principal),
      title: Text(titulo),
      subtitle: descripcion == null ? null : Text(descripcion!),
      trailing: const Icon(Icons.chevron_right),
      onTap: () => Navigator.of(context).push<void>(
        MaterialPageRoute<void>(
          builder: (_) => ContenidoPublicoPantalla(seccion: seccion),
        ),
      ),
    ),
  );
}
