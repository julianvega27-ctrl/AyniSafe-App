import 'package:flutter/material.dart';

import '../../aplicacion/aviso.dart';
import '../../aplicacion/perfil_controlador.dart';
import '../../aplicacion/sesion_controlador.dart';
import '../../datos/perfil_repositorio.dart';
import '../componentes/avatar_iniciales.dart';
import '../componentes/estructura_pantalla.dart';
import '../componentes/mensaje_accesible.dart';
import '../tema.dart';
import 'contenido_publico_pantalla.dart';
import 'editar_perfil_pantalla.dart';

/// Perfil del ciudadano, abierto desde la cabecera. Agrupa datos personales (el correo es de solo
/// lectura y no se presenta como verificado), preferencias (acceso a Alertas), privacidad,
/// información sobre AyniSafe y cierre de sesión.
class PerfilPantalla extends StatefulWidget {
  const PerfilPantalla({
    super.key,
    required this.controlador,
    required this.sesion,
    required this.alAbrirAlertas,
  });

  final PerfilControlador controlador;
  final SesionControlador sesion;

  /// Cierra el perfil y abre el destino Alertas del shell, que conserva su estado.
  final VoidCallback alAbrirAlertas;

  @override
  State<PerfilPantalla> createState() => _PerfilPantallaState();
}

class _PerfilPantallaState extends State<PerfilPantalla> {
  bool _cerrando = false;
  bool _guardado = false;

  @override
  void initState() {
    super.initState();
    widget.controlador.cargar();
  }

  Future<void> _editar() async {
    widget.controlador.reiniciarEdicion();
    final guardo = await Navigator.of(context).push<bool>(
      MaterialPageRoute<bool>(
        builder: (_) => EditarPerfilPantalla(controlador: widget.controlador),
      ),
    );
    if (mounted) setState(() => _guardado = guardo ?? false);
  }

  void _abrir(SeccionPublica seccion) {
    Navigator.of(context).push<void>(
      MaterialPageRoute<void>(
        builder: (_) => ContenidoPublicoPantalla(seccion: seccion),
      ),
    );
  }

  Future<void> _cerrar() async {
    if (_cerrando) return;
    setState(() => _cerrando = true);
    await widget.sesion.cerrar();
    if (mounted) setState(() => _cerrando = false);
  }

  @override
  Widget build(BuildContext context) {
    final tema = Theme.of(context).textTheme;
    return ListenableBuilder(
      listenable: widget.controlador,
      builder: (context, _) {
        final c = widget.controlador;
        return EstructuraPantalla(
          titulo: 'Perfil',
          conBarra: true,
          hijos: [
            // «Mi cuenta» (ajuste ajustes-ui-ux-movil): tarjeta de usuario con avatar de iniciales y
            // secciones con descripción. Las acciones y los textos de negocio no cambian.
            Semantics(
              header: true,
              child: Text('Mi cuenta', style: tema.headlineMedium),
            ),
            const SizedBox(height: Espaciado.s1),
            const Text('Gestiona tus datos, preferencias y privacidad.'),
            const SizedBox(height: Espaciado.s2),
            if (_guardado) ...[
              const MensajeAccesible(
                aviso: Aviso(TipoAviso.exito, 'Guardamos tus cambios.'),
              ),
              const SizedBox(height: Espaciado.s1),
            ],
            if (c.avisoCarga != null) ...[
              MensajeAccesible(
                aviso: c.avisoCarga!,
                etiquetaAccion: 'Reintentar',
                alAccionar: c.cargar,
              ),
              const SizedBox(height: Espaciado.s1),
            ],
            if (c.carga == CargaPerfil.cargando)
              Semantics(
                label: 'Cargando tu perfil',
                child: const Padding(
                  padding: EdgeInsets.all(Espaciado.s2),
                  child: Center(child: CircularProgressIndicator()),
                ),
              )
            else if (c.perfil != null) ...[
              _TarjetaUsuario(perfil: c.perfil!),
              const SizedBox(height: Espaciado.s3),
              Semantics(
                header: true,
                child: Text('Mis datos', style: tema.titleMedium),
              ),
              const SizedBox(height: Espaciado.s1),
              _Datos(perfil: c.perfil!, alEditar: _editar),
            ],
            const SizedBox(height: Espaciado.s3),
            Semantics(
              header: true,
              child: Text('Preferencias', style: tema.titleMedium),
            ),
            const SizedBox(height: Espaciado.s1),
            _GrupoEnlaces(
              enlaces: [
                _Enlace(
                  texto: 'Alertas',
                  descripcion: 'Gestiona de qué zonas y categorías quieres recibir avisos.',
                  icono: Icons.notifications_none,
                  alPulsar: widget.alAbrirAlertas,
                ),
              ],
            ),
            const SizedBox(height: Espaciado.s3),
            Semantics(
              header: true,
              child: Text('Información', style: tema.titleMedium),
            ),
            const SizedBox(height: Espaciado.s1),
            _GrupoEnlaces(
              enlaces: [
                _Enlace(
                  texto: 'Privacidad',
                  descripcion: 'Cómo cuidamos tu información.',
                  icono: Icons.lock_outline,
                  alPulsar: () => _abrir(SeccionPublica.privacidad),
                ),
                _Enlace(
                  texto: 'Acerca de AyniSafe',
                  descripcion: 'Finalidad y cómo funciona la app.',
                  icono: Icons.info_outline,
                  alPulsar: () => _abrir(SeccionPublica.app),
                ),
                _Enlace(
                  texto: 'Desarrolladores',
                  descripcion: 'Conoce al equipo detrás de AyniSafe.',
                  icono: Icons.groups_outlined,
                  alPulsar: () => _abrir(SeccionPublica.desarrolladores),
                ),
                _Enlace(
                  texto: 'Contactos de emergencia',
                  descripcion: 'Números y servicios de ayuda.',
                  icono: Icons.call_outlined,
                  alPulsar: () => _abrir(SeccionPublica.contactos),
                ),
              ],
            ),
            const SizedBox(height: Espaciado.s4),
            // Salida del origen (OutlinedButton.icon), con estado de carga y una sola solicitud.
            OutlinedButton.icon(
              onPressed: _cerrando ? null : _cerrar,
              icon: _cerrando
                  ? SizedBox.square(
                      dimension: MediaQuery.textScalerOf(context).scale(18),
                      child: const CircularProgressIndicator(strokeWidth: 2),
                    )
                  : const Icon(Icons.logout),
              label: Text(_cerrando ? 'Cerrando sesión…' : 'Cerrar sesión'),
            ),
            const SizedBox(height: Espaciado.s2),
          ],
        );
      },
    );
  }
}

/// Tarjeta de usuario: avatar de iniciales (decorativo), nombre, correo e insignia de cuenta.
class _TarjetaUsuario extends StatelessWidget {
  const _TarjetaUsuario({required this.perfil});

  final PerfilCiudadano perfil;

  @override
  Widget build(BuildContext context) {
    final tema = Theme.of(context).textTheme;
    return Card(
      margin: EdgeInsets.zero,
      child: Padding(
        padding: const EdgeInsets.all(Espaciado.s2),
        child: Row(
          children: [
            AvatarIniciales(nombre: perfil.nombre),
            const SizedBox(width: Espaciado.s2),
            Expanded(
              child: Semantics(
                container: true,
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      perfil.nombre,
                      style: tema.titleLarge?.copyWith(
                        fontWeight: FontWeight.w800,
                      ),
                    ),
                    Text(
                      perfil.correo,
                      style: const TextStyle(color: Colores.textoSecundario),
                    ),
                    const SizedBox(height: Espaciado.s1),
                    DecoratedBox(
                      decoration: BoxDecoration(
                        color: Colores.seleccion,
                        borderRadius: BorderRadius.circular(Radios.control),
                      ),
                      child: const Padding(
                        padding: EdgeInsets.symmetric(
                          horizontal: Espaciado.s1 + 4,
                          vertical: 6,
                        ),
                        child: Row(
                          mainAxisSize: MainAxisSize.min,
                          children: [
                            ExcludeSemantics(
                              child: Icon(
                                Icons.person_outline,
                                size: 18,
                                color: Colores.principal,
                              ),
                            ),
                            SizedBox(width: 6),
                            Flexible(
                              child: Text(
                                'Cuenta registrada',
                                style: TextStyle(fontWeight: FontWeight.w600),
                              ),
                            ),
                          ],
                        ),
                      ),
                    ),
                  ],
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _Datos extends StatelessWidget {
  const _Datos({required this.perfil, required this.alEditar});

  final PerfilCiudadano perfil;
  final VoidCallback alEditar;

  @override
  Widget build(BuildContext context) {
    Widget fila(IconData icono, String etiqueta, String valor, {Widget? fin}) =>
        Semantics(
          container: true,
          child: ListTile(
            minTileHeight: alturaMinimaControl,
            leading: ExcludeSemantics(child: Icon(icono)),
            title: Text(
              etiqueta,
              style: const TextStyle(fontWeight: FontWeight.w700),
            ),
            subtitle: Text(valor),
            trailing: fin,
          ),
        );

    return Card(
      margin: EdgeInsets.zero,
      child: Padding(
        padding: const EdgeInsets.all(Espaciado.s1),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            fila(
              Icons.mail_outline,
              'Correo',
              perfil.correo,
              fin: const ExcludeSemantics(child: Icon(Icons.lock_outline)),
            ),
            const Divider(height: 1),
            fila(
              Icons.call_outlined,
              'Teléfono',
              perfil.telefono ?? 'No registrado',
            ),
            const Divider(height: 1),
            fila(
              Icons.shield_outlined,
              'Compartir teléfono',
              perfil.compartirTelefono ? 'Autorizado' : 'No autorizado',
            ),
            const SizedBox(height: Espaciado.s1),
            Padding(
              padding: const EdgeInsets.symmetric(horizontal: Espaciado.s1),
              child: OutlinedButton.icon(
                onPressed: alEditar,
                icon: const Icon(Icons.edit_outlined),
                label: const Text('Editar datos'),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

/// Opciones agrupadas en una tarjeta, separadas por divisores.
class _GrupoEnlaces extends StatelessWidget {
  const _GrupoEnlaces({required this.enlaces});

  final List<_Enlace> enlaces;

  @override
  Widget build(BuildContext context) {
    return Card(
      margin: EdgeInsets.zero,
      child: Column(
        children: [
          for (var i = 0; i < enlaces.length; i++) ...[
            if (i > 0) const Divider(height: 1),
            enlaces[i],
          ],
        ],
      ),
    );
  }
}

/// Opción del perfil (icono, título, descripción y chevron).
class _Enlace extends StatelessWidget {
  const _Enlace({
    required this.texto,
    required this.descripcion,
    required this.icono,
    required this.alPulsar,
  });

  final String texto;
  final String descripcion;
  final IconData icono;
  final VoidCallback alPulsar;

  @override
  Widget build(BuildContext context) {
    return ListTile(
      minTileHeight: alturaMinimaControl,
      leading: ExcludeSemantics(child: Icon(icono)),
      title: Text(texto, style: const TextStyle(fontWeight: FontWeight.w700)),
      subtitle: Text(descripcion),
      trailing: const ExcludeSemantics(child: Icon(Icons.chevron_right)),
      onTap: alPulsar,
    );
  }
}
