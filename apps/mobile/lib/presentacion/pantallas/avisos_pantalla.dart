import 'package:flutter/material.dart';

import '../../aplicacion/avisos_controlador.dart';
import '../../datos/alertas_repositorio.dart';
import '../../datos/incidentes_repositorio.dart';
import '../componentes/icono_servicio.dart';
import '../componentes/tarjeta_mensaje.dart';
import '../tema.dart';
import 'seguimiento_pantallas.dart';

/// Avisos del ciudadano (P8, spec `movil/avisos-alertas`): cambios de sus reportes y alertas preventivas.
/// Abrir un aviso lo marca como leído; el de autor abre el detalle de su reporte y el preventivo, el mapa
/// filtrado por su distrito. Sin avisos de ejemplo.
class AvisosPantalla extends StatefulWidget {
  const AvisosPantalla({
    super.key,
    required this.repositorio,
    required this.incidentes,
    required this.obtenerToken,
    required this.cuandoSesionInvalida,
    required this.contador,
    required this.alAbrirMapa,
    this.ahora,
  });

  final AlertasRepositorio repositorio;
  final IncidentesRepositorio incidentes;
  final String? Function() obtenerToken;
  final VoidCallback cuandoSesionInvalida;
  final AvisosControlador contador;
  final void Function(String distritoId) alAbrirMapa;
  final DateTime Function()? ahora;

  @override
  State<AvisosPantalla> createState() => _AvisosPantallaState();
}

class _AvisosPantallaState extends State<AvisosPantalla> {
  Consulta<List<Aviso>>? _r;
  String? _error;
  _Filtro _filtro = _Filtro.todos;

  @override
  void initState() {
    super.initState();
    _cargar();
  }

  Future<void> _cargar() async {
    final token = widget.obtenerToken();
    if (token == null) return;
    setState(() {
      _r = null;
      _error = null;
    });
    final r = await widget.repositorio.avisos(token);
    if (!mounted) return;
    if (r is ConsultaSesionInvalida<List<Aviso>>) {
      widget.cuandoSesionInvalida();
      return;
    }
    setState(() => _r = r);
    widget.contador.refrescar();
  }

  Future<void> _abrir(Aviso a) async {
    final token = widget.obtenerToken();
    if (token == null) return;
    if (!a.leido) {
      final r = await widget.repositorio.marcarLeido(token, a.id);
      if (!mounted) return;
      if (r is ConsultaSesionInvalida<void>) {
        widget.cuandoSesionInvalida();
        return;
      }
      final actual = _r;
      if (actual is ConsultaObtenida<List<Aviso>>) {
        setState(
          () => _r = ConsultaObtenida([
            for (final x in actual.valor) x.id == a.id ? x.marcadoLeido() : x,
          ]),
        );
      }
      widget.contador.refrescar();
    }
    if (!mounted) return;
    final referencia = a.referencia;
    final distrito = a.distritoId;
    if (a.esPreventivo && distrito != null) {
      widget.alAbrirMapa(distrito);
    } else if (referencia != null) {
      Navigator.of(context).push<void>(
        MaterialPageRoute<void>(
          builder: (_) => DetalleIncidentePantalla(
            repositorio: widget.incidentes,
            obtenerToken: widget.obtenerToken,
            referencia: referencia,
            cuandoSesionInvalida: widget.cuandoSesionInvalida,
          ),
        ),
      );
    }
  }

  Future<void> _marcarTodos() async {
    final token = widget.obtenerToken();
    if (token == null) return;
    final r = await widget.repositorio.marcarTodos(token);
    if (!mounted) return;
    if (r is ConsultaObtenida<void>) {
      await _cargar();
    } else {
      setState(() => _error = 'No se pudieron marcar los avisos como leídos.');
    }
  }

  String _antiguedad(DateTime t) {
    final min = (widget.ahora?.call() ?? DateTime.now())
        .difference(t)
        .inMinutes;
    if (min < 1) return 'hace un momento';
    if (min < 60) return 'hace $min min';
    if (min < 60 * 24) return 'hace ${min ~/ 60} h';
    final dias = min ~/ (60 * 24);
    return dias == 1 ? 'hace 1 día' : 'hace $dias días';
  }

  @override
  Widget build(BuildContext context) {
    final r = _r;
    final tema = Theme.of(context);
    return RefreshIndicator(
      onRefresh: _cargar,
      child: ListView(
        padding: const EdgeInsets.all(Espaciado.s2),
        children: [
          Row(
            children: [
              const CuadroIcono(
                icono: Icons.notifications_outlined,
                color: Colores.principal,
                fondo: Colores.seleccion,
              ),
              const SizedBox(width: Espaciado.s2),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Semantics(
                      header: true,
                      child: Text(
                        'Avisos',
                        style: tema.textTheme.titleLarge?.copyWith(
                          fontWeight: FontWeight.w800,
                        ),
                      ),
                    ),
                    const Text(
                      'Cambios de tus reportes y alertas de tu zona.',
                      style: TextStyle(color: Colores.textoSecundario),
                    ),
                  ],
                ),
              ),
            ],
          ),
          const SizedBox(height: Espaciado.s2),
          if (_error != null)
            TarjetaMensaje(
              icono: Icons.error_outline,
              colorIcono: tema.colorScheme.error,
              child: Text(_error!),
            ),
          switch (r) {
            null => const Padding(
              padding: EdgeInsets.all(Espaciado.s3),
              child: Center(
                child: CircularProgressIndicator(
                  semanticsLabel: 'Cargando avisos',
                ),
              ),
            ),
            ConsultaObtenida(:final valor) when valor.isEmpty =>
              const TarjetaMensaje(
                icono: Icons.notifications_none,
                child: Text('No tienes avisos por ahora.'),
              ),
            ConsultaObtenida(:final valor) => _Lista(
              avisos: valor,
              filtro: _filtro,
              ahora: widget.ahora?.call() ?? DateTime.now(),
              antiguedad: _antiguedad,
              alCambiarFiltro: (f) => setState(() => _filtro = f),
              alMarcarTodos: _marcarTodos,
              alAbrir: _abrir,
            ),
            _ => TarjetaMensaje(
              icono: Icons.cloud_off_outlined,
              colorIcono: tema.colorScheme.error,
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    r is ConsultaSinConexion<List<Aviso>>
                        ? 'Sin conexión. Revisa tu internet e inténtalo de nuevo.'
                        : 'No se pudieron cargar tus avisos.',
                  ),
                  TextButton(
                    onPressed: _cargar,
                    child: const Text('Reintentar'),
                  ),
                ],
              ),
            ),
          },
        ],
      ),
    );
  }
}

enum _Filtro { todos, sinLeer }

/// Lista con filtro Todos / Sin leer, «Marcar todo como leído» y grupos Hoy / Anteriores.
class _Lista extends StatelessWidget {
  const _Lista({
    required this.avisos,
    required this.filtro,
    required this.ahora,
    required this.antiguedad,
    required this.alCambiarFiltro,
    required this.alMarcarTodos,
    required this.alAbrir,
  });

  final List<Aviso> avisos;
  final _Filtro filtro;
  final DateTime ahora;
  final String Function(DateTime) antiguedad;
  final ValueChanged<_Filtro> alCambiarFiltro;
  final VoidCallback alMarcarTodos;
  final void Function(Aviso) alAbrir;

  bool _esHoy(DateTime t) {
    final l = t.toLocal();
    final a = ahora.toLocal();
    return l.year == a.year && l.month == a.month && l.day == a.day;
  }

  @override
  Widget build(BuildContext context) {
    final sinLeer = avisos.where((a) => !a.leido).length;
    final visibles = filtro == _Filtro.sinLeer
        ? avisos.where((a) => !a.leido).toList()
        : avisos;
    final hoy = [
      for (final a in visibles)
        if (_esHoy(a.creadoEn)) a,
    ];
    final antes = [
      for (final a in visibles)
        if (!_esHoy(a.creadoEn)) a,
    ];
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Wrap(
          spacing: Espaciado.s1,
          runSpacing: Espaciado.s1,
          crossAxisAlignment: WrapCrossAlignment.center,
          children: [
            Container(
              padding: const EdgeInsets.all(3),
              decoration: BoxDecoration(
                color: Colors.white,
                border: Border.all(color: Colores.bordeContenedor),
                borderRadius: BorderRadius.circular(999),
              ),
              child: Row(
                mainAxisSize: MainAxisSize.min,
                children: [
                  _Segmento(
                    texto: 'Todos (${avisos.length})',
                    activo: filtro == _Filtro.todos,
                    alPulsar: () => alCambiarFiltro(_Filtro.todos),
                  ),
                  _Segmento(
                    texto: 'Sin leer ($sinLeer)',
                    activo: filtro == _Filtro.sinLeer,
                    alPulsar: () => alCambiarFiltro(_Filtro.sinLeer),
                  ),
                ],
              ),
            ),
            if (sinLeer > 0)
              TextButton.icon(
                onPressed: alMarcarTodos,
                icon: const Icon(Icons.done_all, size: 18),
                label: const Text('Marcar todo como leído'),
              ),
          ],
        ),
        const SizedBox(height: Espaciado.s1),
        if (visibles.isEmpty)
          const TarjetaMensaje(
            icono: Icons.done_all,
            child: Text('No tienes avisos sin leer.'),
          ),
        if (hoy.isNotEmpty) ..._grupo(context, 'Hoy', hoy),
        if (antes.isNotEmpty) ..._grupo(context, 'Anteriores', antes),
      ],
    );
  }

  List<Widget> _grupo(BuildContext context, String titulo, List<Aviso> lista) =>
      [
        Semantics(
          header: true,
          child: Padding(
            padding: const EdgeInsets.symmetric(vertical: Espaciado.s1),
            child: Text(titulo, style: Theme.of(context).textTheme.titleSmall),
          ),
        ),
        for (final a in lista)
          _TarjetaAviso(
            aviso: a,
            antiguedad: antiguedad(a.creadoEn),
            alAbrir: () => alAbrir(a),
          ),
      ];
}

/// Mitad de la píldora «Todos / Sin leer»: la activa va en verde oscuro.
class _Segmento extends StatelessWidget {
  const _Segmento({
    required this.texto,
    required this.activo,
    required this.alPulsar,
  });

  final String texto;
  final bool activo;
  final VoidCallback alPulsar;

  @override
  Widget build(BuildContext context) => Semantics(
    button: true,
    selected: activo,
    child: Material(
      color: activo ? Colores.principal : Colors.transparent,
      borderRadius: BorderRadius.circular(999),
      child: InkWell(
        borderRadius: BorderRadius.circular(999),
        onTap: alPulsar,
        child: ConstrainedBox(
          constraints: const BoxConstraints(minHeight: 40),
          child: Padding(
            padding: const EdgeInsets.symmetric(horizontal: Espaciado.s2),
            child: Center(
              child: Text(
                texto,
                style: TextStyle(
                  fontWeight: FontWeight.w700,
                  color: activo ? Colors.white : Colores.cabecera,
                ),
              ),
            ),
          ),
        ),
      ),
    ),
  );
}

class _TarjetaAviso extends StatelessWidget {
  const _TarjetaAviso({
    required this.aviso,
    required this.antiguedad,
    required this.alAbrir,
  });

  final Aviso aviso;
  final String antiguedad;
  final VoidCallback alAbrir;

  @override
  Widget build(BuildContext context) {
    final preventivo = aviso.esPreventivo;
    final ref = aviso.referencia;
    return Card(
      color: aviso.leido ? null : const Color(0xFFF1FBF7),
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(Radios.tarjeta),
        side: BorderSide(
          color: aviso.leido ? Colores.bordeContenedor : Colores.indicador,
        ),
      ),
      child: InkWell(
        borderRadius: BorderRadius.circular(Radios.control),
        onTap: alAbrir,
        child: Padding(
          padding: const EdgeInsets.all(Espaciado.s2),
          child: Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              CuadroIcono(
                icono: preventivo
                    ? Icons.warning_amber_outlined
                    : Icons.notifications_outlined,
                color: preventivo ? Colores.aviso : Colores.principal,
                fondo: preventivo ? Colores.fondoAviso : Colores.seleccion,
              ),
              const SizedBox(width: Espaciado.s1),
              const ExcludeSemantics(
                child: SizedBox(
                  height: 48,
                  child: VerticalDivider(width: Espaciado.s2),
                ),
              ),
              const SizedBox(width: Espaciado.s1),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      aviso.titulo,
                      style: TextStyle(
                        fontWeight: aviso.leido
                            ? FontWeight.w500
                            : FontWeight.w800,
                      ),
                    ),
                    Text(aviso.mensaje),
                    if (ref != null)
                      Text(
                        ref,
                        style: const TextStyle(color: Colores.textoSecundario),
                      ),
                    const SizedBox(height: 4),
                    Wrap(
                      spacing: Espaciado.s1,
                      crossAxisAlignment: WrapCrossAlignment.center,
                      children: [
                        const ExcludeSemantics(
                          child: Icon(
                            Icons.schedule,
                            size: 16,
                            color: Colores.textoSecundario,
                          ),
                        ),
                        Text(
                          antiguedad,
                          style: const TextStyle(
                            color: Colores.textoSecundario,
                          ),
                        ),
                        if (!aviso.leido) ...[
                          const ExcludeSemantics(
                            child: Icon(
                              Icons.circle,
                              size: 10,
                              color: Colores.principal,
                            ),
                          ),
                          const Text(
                            'Sin leer',
                            style: TextStyle(
                              color: Colores.principal,
                              fontWeight: FontWeight.w700,
                            ),
                          ),
                        ],
                      ],
                    ),
                  ],
                ),
              ),
              const ExcludeSemantics(child: Icon(Icons.chevron_right)),
            ],
          ),
        ),
      ),
    );
  }
}
