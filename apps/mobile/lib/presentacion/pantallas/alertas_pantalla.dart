import 'package:flutter/material.dart';

import '../../datos/alertas_repositorio.dart';
import '../../datos/incidentes_repositorio.dart';
import '../../datos/ubicacion.dart';
import '../componentes/icono_servicio.dart';
import '../componentes/tarjeta_mensaje.dart';
import '../tema.dart';

/// Alertas preventivas (P8, spec `movil/avisos-alertas`): preferencias del ciudadano con cuenta y
/// ubicación compartida por acción expresa (24 h). Abrir la pantalla no pide permisos; la ubicación se
/// pide solo al pulsar «Compartir mi ubicación para alertas». Sin sesión explica que requiere cuenta.
class AlertasPantalla extends StatefulWidget {
  const AlertasPantalla({
    super.key,
    required this.repositorio,
    required this.incidentes,
    required this.ubicacion,
    required this.obtenerToken,
    required this.cuandoSesionInvalida,
    required this.alIniciarSesion,
    this.ahora,
  });

  final AlertasRepositorio repositorio;
  final IncidentesRepositorio incidentes;
  final UbicacionPuerto ubicacion;

  /// null: sin sesión.
  final String? Function() obtenerToken;
  final VoidCallback cuandoSesionInvalida;
  final VoidCallback alIniciarSesion;
  final DateTime Function()? ahora;

  @override
  State<AlertasPantalla> createState() => _AlertasPantallaState();
}

class _AlertasPantallaState extends State<AlertasPantalla> {
  Consulta<PreferenciasAlertas>? _r;
  PreferenciasAlertas? _edicion;
  PreferenciasAlertas? _guardado;
  List<DistritoCatalogo> _distritos = const [];
  List<CategoriaIncidente> _categorias = const [];
  bool _guardando = false;
  bool _ubicando = false;
  String? _mensaje;
  bool _mensajeError = false;

  bool get _conSesion => widget.obtenerToken() != null;

  @override
  void initState() {
    super.initState();
    if (_conSesion) _cargar();
  }

  Future<void> _cargar() async {
    final token = widget.obtenerToken();
    if (token == null) return;
    setState(() => _r = null);
    final resultados = await Future.wait<Object>([
      widget.repositorio.preferencias(token),
      widget.incidentes.distritos(),
      widget.incidentes.categorias(),
    ]);
    if (!mounted) return;
    final p = resultados[0] as Consulta<PreferenciasAlertas>;
    if (p is ConsultaSesionInvalida<PreferenciasAlertas>) {
      widget.cuandoSesionInvalida();
      return;
    }
    final d = resultados[1] as Consulta<List<DistritoCatalogo>>;
    final c = resultados[2] as Consulta<List<CategoriaIncidente>>;
    setState(() {
      _r = p;
      _edicion = p is ConsultaObtenida<PreferenciasAlertas> ? p.valor : null;
      _guardado = _edicion;
      _distritos = d is ConsultaObtenida<List<DistritoCatalogo>>
          ? d.valor
          : const [];
      _categorias = c is ConsultaObtenida<List<CategoriaIncidente>>
          ? c.valor
          : const [];
    });
  }

  void _avisar(String texto, {bool error = false}) => setState(() {
    _mensaje = texto;
    _mensajeError = error;
  });

  Future<void> _guardar() async {
    final token = widget.obtenerToken();
    final p = _edicion;
    if (token == null || p == null || _guardando) return;
    setState(() => _guardando = true);
    final r = await widget.repositorio.guardarPreferencias(token, p);
    if (!mounted) return;
    setState(() => _guardando = false);
    switch (r) {
      case GuardadoOk(:final valor):
        setState(() {
          _edicion = valor;
          _guardado = valor;
        });
        _avisar('Preferencias guardadas.');
      case GuardadoInvalido():
        _avisar('Revisa los distritos y categorías elegidos.', error: true);
      case GuardadoFallido(:final consulta)
          when consulta is ConsultaSesionInvalida<PreferenciasAlertas>:
        widget.cuandoSesionInvalida();
      case GuardadoFallido():
        _avisar(
          'No se pudieron guardar tus preferencias. Inténtalo de nuevo.',
          error: true,
        );
    }
  }

  Future<void> _compartir() async {
    final token = widget.obtenerToken();
    if (token == null || _ubicando) return;
    setState(() => _ubicando = true);
    final u = await widget.ubicacion.obtener();
    if (!mounted) return;
    if (u is! UbicacionObtenida) {
      setState(() => _ubicando = false);
      _avisar(
        u is UbicacionDenegada
            ? 'No diste permiso de ubicación. Tus distritos siguen activos.'
            : 'No se pudo obtener tu ubicación. Tus distritos siguen activos.',
        error: true,
      );
      return;
    }
    final r = await widget.repositorio.compartirUbicacion(
      token,
      u.punto.latitud,
      u.punto.longitud,
    );
    if (!mounted) return;
    setState(() => _ubicando = false);
    switch (r) {
      case GuardadoOk(:final valor):
        setState(() {
          _edicion = (_edicion ?? valor)._conUbicacion(valor.ubicacion);
          _guardado = _guardado?._conUbicacion(valor.ubicacion);
        });
        _avisar('Ubicación compartida para alertas durante 24 horas.');
      case GuardadoFallido(:final consulta)
          when consulta is ConsultaSesionInvalida<PreferenciasAlertas>:
        widget.cuandoSesionInvalida();
      case _:
        _avisar(
          'No se pudo compartir tu ubicación. Inténtalo de nuevo.',
          error: true,
        );
    }
  }

  Future<void> _borrar() async {
    final token = widget.obtenerToken();
    if (token == null) return;
    final r = await widget.repositorio.borrarUbicacion(token);
    if (!mounted) return;
    if (r is ConsultaObtenida<void>) {
      setState(() {
        _edicion = _edicion?._conUbicacion(null);
        _guardado = _guardado?._conUbicacion(null);
      });
      _avisar(
        'Ubicación borrada. Las alertas por cercanía se detienen hasta que compartas otra.',
      );
    } else if (r is ConsultaSesionInvalida<void>) {
      widget.cuandoSesionInvalida();
    } else {
      _avisar(
        'No se pudo borrar tu ubicación. Inténtalo de nuevo.',
        error: true,
      );
    }
  }

  void _seleccionar(bool distritos, bool todo) {
    final p = _edicion;
    if (p == null) return;
    setState(
      () => _edicion = distritos
          ? p.copiar(
              distritos: todo ? {for (final d in _distritos) d.id} : <String>{},
            )
          : p.copiar(
              categorias: todo
                  ? {for (final c in _categorias) c.id}
                  : <String>{},
            ),
    );
  }

  void _restablecer() {
    final g = _guardado;
    if (g == null) return;
    setState(() {
      _edicion = g;
      _mensaje = null;
    });
  }

  String _hace(DateTime t) {
    final min = (widget.ahora?.call() ?? DateTime.now())
        .difference(t)
        .inMinutes;
    if (min < 1) return 'hace un momento';
    if (min < 60) return 'hace $min min';
    return 'hace ${min ~/ 60} h';
  }

  @override
  Widget build(BuildContext context) {
    final tema = Theme.of(context);
    final encabezado = [
      Semantics(
        header: true,
        child: Text(
          'Alertas',
          style: tema.textTheme.titleLarge?.copyWith(
            fontWeight: FontWeight.w800,
          ),
        ),
      ),
      const SizedBox(height: 4),
    ];
    if (!_conSesion) {
      return ListView(
        padding: const EdgeInsets.all(Espaciado.s2),
        children: [
          ...encabezado,
          const TarjetaMensaje(
            icono: Icons.person_outline,
            child: Text(
              'Las alertas preventivas y los avisos de tus reportes requieren una cuenta. '
              'Si reportaste como invitado, consulta tu caso con tu código.',
            ),
          ),
          const SizedBox(height: Espaciado.s2),
          FilledButton(
            onPressed: widget.alIniciarSesion,
            child: const Text('Iniciar sesión o crear cuenta'),
          ),
        ],
      );
    }
    final r = _r;
    final p = _edicion;
    return ListView(
      padding: const EdgeInsets.all(Espaciado.s2),
      children: [
        ...encabezado,
        const Text('Elige zonas y tipos de incidente.'),
        if (_mensaje != null) ...[
          const SizedBox(height: Espaciado.s2),
          Semantics(
            liveRegion: true,
            child: TarjetaMensaje(
              icono: _mensajeError
                  ? Icons.error_outline
                  : Icons.check_circle_outline,
              colorIcono: _mensajeError ? tema.colorScheme.error : null,
              child: Text(_mensaje!),
            ),
          ),
        ],
        if (r == null)
          const Padding(
            padding: EdgeInsets.all(Espaciado.s3),
            child: Center(
              child: CircularProgressIndicator(
                semanticsLabel: 'Cargando preferencias',
              ),
            ),
          )
        else if (p == null)
          TarjetaMensaje(
            icono: Icons.cloud_off_outlined,
            colorIcono: tema.colorScheme.error,
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                const Text('No se pudieron cargar tus preferencias.'),
                TextButton(onPressed: _cargar, child: const Text('Reintentar')),
              ],
            ),
          )
        else ...[
          _Franja(
            distritos: p.distritos.length,
            categorias: p.categorias.length,
            cercania: p.cercaniaActiva,
          ),
          const SizedBox(height: Espaciado.s1),
          _TarjetaInterruptor(
            icono: Icons.notifications_outlined,
            titulo: 'Avisos de mis reportes',
            descripcion:
                'Cambios de estado y cierre de los incidentes que informaste.',
            valor: p.seguimientoActivo,
            alCambiar: (v) =>
                setState(() => _edicion = p.copiar(seguimientoActivo: v)),
          ),
          _TarjetaInterruptor(
            icono: Icons.campaign_outlined,
            titulo: 'Recibir alertas preventivas',
            descripcion: 'Desactívalas cuando quieras; tus reportes y su seguimiento no cambian.',
            valor: p.preventivasActivas,
            alCambiar: (v) =>
                setState(() => _edicion = p.copiar(preventivasActivas: v)),
          ),
          _TarjetaSeleccion(
            icono: Icons.location_city_outlined,
            titulo: 'Distritos',
            habilitada: p.preventivasActivas,
            alSeleccionarTodo: () => _seleccionar(true, true),
            alLimpiar: () => _seleccionar(true, false),
            fichas: [
              for (final d in _distritos)
                FilterChip(
                  label: Text(d.nombre),
                  showCheckmark: true,
                  selected: p.distritos.contains(d.id),
                  onSelected: p.preventivasActivas
                      ? (v) => setState(
                          () => _edicion = p.copiar(
                            distritos: v
                                ? {...p.distritos, d.id}
                                : ({...p.distritos}..remove(d.id)),
                          ),
                        )
                      : null,
                ),
            ],
          ),
          _TarjetaSeleccion(
            icono: Icons.category_outlined,
            titulo: 'Categorías',
            habilitada: p.preventivasActivas,
            alSeleccionarTodo: () => _seleccionar(false, true),
            alLimpiar: () => _seleccionar(false, false),
            fichas: [
              for (final c in _categorias)
                FilterChip(
                  label: Text(c.nombre),
                  showCheckmark: true,
                  selected: p.categorias.contains(c.id),
                  onSelected: p.preventivasActivas
                      ? (v) => setState(
                          () => _edicion = p.copiar(
                            categorias: v
                                ? {...p.categorias, c.id}
                                : ({...p.categorias}..remove(c.id)),
                          ),
                        )
                      : null,
                ),
            ],
          ),
          Card(
            child: Padding(
              padding: const EdgeInsets.all(Espaciado.s2),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  SwitchListTile(
                    contentPadding: EdgeInsets.zero,
                    value: p.cercaniaActiva,
                    onChanged: p.preventivasActivas
                        ? (v) => setState(
                            () => _edicion = p.copiar(cercaniaActiva: v),
                          )
                        : null,
                    secondary: CuadroIcono(
                      icono: Icons.my_location,
                      color: Colores.acentoMapa,
                      fondo: tinte(Colores.acentoMapa),
                    ),
                    title: const Text('Alertas cerca de mí'),
                    subtitle: const Text(
                      'Ubicación que compartes tú: 24 h y 1 km.',
                    ),
                  ),
                  if (p.cercaniaActiva) ...[
                    if (p.ubicacion == null || !p.ubicacion!.vigente)
                      const TarjetaMensaje(
                        icono: Icons.location_off_outlined,
                        child: Text(
                          'Sin ubicación vigente. Compártela para recibir alertas cercanas.',
                        ),
                      )
                    else
                      TarjetaMensaje(
                        icono: Icons.location_on_outlined,
                        child: Text(
                          'Ubicación compartida vigente. Ubicación actualizada ${_hace(p.ubicacion!.actualizadaEn)}. '
                          'Vence a las ${TimeOfDay.fromDateTime(p.ubicacion!.venceEn.toLocal()).format(context)} · radio de 1 km.',
                        ),
                      ),
                    const SizedBox(height: Espaciado.s1),
                    OutlinedButton.icon(
                      onPressed: _ubicando ? null : _compartir,
                      icon: const Icon(Icons.my_location),
                      label: Text(
                        _ubicando
                            ? 'Obteniendo ubicación…'
                            : (p.ubicacion?.vigente ?? false)
                            ? 'Actualizar mi ubicación'
                            : 'Compartir mi ubicación para alertas',
                      ),
                    ),
                    if (p.ubicacion != null)
                      TextButton.icon(
                        onPressed: _borrar,
                        icon: const Icon(Icons.delete_outline),
                        label: Text(
                          p.ubicacion!.vigente
                              ? 'Dejar de compartir'
                              : 'Borrar ubicación',
                        ),
                      ),
                    const Text(
                      'La ubicación no se actualiza automáticamente.',
                      style: TextStyle(color: Colores.textoSecundario),
                    ),
                  ],
                ],
              ),
            ),
          ),
          const SizedBox(height: Espaciado.s3),
          FilledButton(
            onPressed: _guardando ? null : _guardar,
            child: Text(_guardando ? 'Guardando…' : 'Guardar preferencias'),
          ),
          TextButton(
            onPressed: _guardando ? null : _restablecer,
            child: const Text('Restablecer cambios'),
          ),
        ],
      ],
    );
  }
}

extension on PreferenciasAlertas {
  PreferenciasAlertas _conUbicacion(UbicacionCompartida? u) =>
      PreferenciasAlertas(
        preventivasActivas: preventivasActivas,
        distritos: distritos,
        categorias: categorias,
        cercaniaActiva: cercaniaActiva,
        seguimientoActivo: seguimientoActivo,
        ubicacion: u,
      );
}

/// Franja resumen: distritos y categorías elegidos y estado de la cercanía.
class _Franja extends StatelessWidget {
  const _Franja({
    required this.distritos,
    required this.categorias,
    required this.cercania,
  });

  final int distritos;
  final int categorias;
  final bool cercania;

  @override
  Widget build(BuildContext context) => Container(
    padding: const EdgeInsets.all(Espaciado.s2),
    decoration: BoxDecoration(
      color: Colores.fondoInfo,
      borderRadius: BorderRadius.circular(Radios.control),
    ),
    child: IntrinsicHeight(
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          _celda(Icons.place_outlined, 'Distritos: $distritos'),
          const VerticalDivider(width: Espaciado.s2),
          _celda(Icons.grid_view_outlined, 'Categorías: $categorias'),
          const VerticalDivider(width: Espaciado.s2),
          _celda(
            Icons.my_location,
            'Cercanía: ${cercania ? 'activada' : 'desactivada'}',
          ),
        ],
      ),
    ),
  );

  Widget _celda(IconData icono, String texto) => Expanded(
    child: MergeSemantics(
      child: Column(
        children: [
          ExcludeSemantics(
            child: Icon(icono, color: Colores.principal, size: 22),
          ),
          const SizedBox(height: 4),
          Text(
            texto,
            textAlign: TextAlign.center,
            style: const TextStyle(fontWeight: FontWeight.w700),
          ),
        ],
      ),
    ),
  );
}

class _TarjetaInterruptor extends StatelessWidget {
  const _TarjetaInterruptor({
    required this.icono,
    required this.titulo,
    required this.descripcion,
    required this.valor,
    required this.alCambiar,
  });

  final IconData icono;
  final String titulo;
  final String descripcion;
  final bool valor;
  final ValueChanged<bool> alCambiar;

  @override
  Widget build(BuildContext context) => Card(
    child: SwitchListTile(
      value: valor,
      onChanged: alCambiar,
      secondary: CuadroIcono(
        icono: icono,
        color: Colores.principal,
        fondo: Colores.seleccion,
      ),
      title: Text(titulo),
      subtitle: Text(descripcion),
    ),
  );
}

class _TarjetaSeleccion extends StatelessWidget {
  const _TarjetaSeleccion({
    required this.icono,
    required this.titulo,
    required this.habilitada,
    required this.alSeleccionarTodo,
    required this.alLimpiar,
    required this.fichas,
  });

  final IconData icono;
  final String titulo;
  final bool habilitada;
  final VoidCallback alSeleccionarTodo;
  final VoidCallback alLimpiar;
  final List<Widget> fichas;

  @override
  Widget build(BuildContext context) {
    final acciones = [
      TextButton(
        onPressed: habilitada ? alSeleccionarTodo : null,
        child: const Text('Seleccionar todo'),
      ),
      TextButton(
        onPressed: habilitada ? alLimpiar : null,
        child: const Text('Limpiar'),
      ),
    ];
    return Card(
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
                  tamano: 40,
                ),
                const SizedBox(width: Espaciado.s2),
                Expanded(
                  child: Semantics(
                    header: true,
                    child: Text(
                      titulo,
                      style: Theme.of(context).textTheme.titleMedium
                          ?.copyWith(fontWeight: FontWeight.w800),
                    ),
                  ),
                ),
              ],
            ),
            // Bajo el título: en la misma fila el título se partía en dos.
            Wrap(children: acciones),
            Wrap(
              spacing: Espaciado.s1,
              runSpacing: Espaciado.s1,
              children: fichas,
            ),
          ],
        ),
      ),
    );
  }
}
