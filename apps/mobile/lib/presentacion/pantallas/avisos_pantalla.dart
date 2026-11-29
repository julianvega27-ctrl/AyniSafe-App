import 'package:flutter/material.dart';

import '../../aplicacion/avisos_controlador.dart';
import '../../datos/alertas_repositorio.dart';
import '../../datos/incidentes_repositorio.dart';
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
          Semantics(
            header: true,
            child: Text(
              'Avisos',
              style: tema.textTheme.titleLarge?.copyWith(
                fontWeight: FontWeight.w800,
              ),
            ),
          ),
          const SizedBox(height: 4),
          const Text(
            'Cambios de tus reportes y alertas de los distritos y categorías que elegiste.',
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
                child: Text(
                  'No tienes avisos. Te avisaremos cuando cambie el estado de tus reportes.',
                ),
              ),
            ConsultaObtenida(:final valor) => Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                if (valor.any((a) => !a.leido))
                  Align(
                    alignment: Alignment.centerRight,
                    child: TextButton(
                      onPressed: _marcarTodos,
                      child: const Text('Marcar todos como leídos'),
                    ),
                  ),
                for (final a in valor)
                  Card(
                    child: ListTile(
                      leading: Icon(
                        a.esPreventivo
                            ? Icons.warning_amber_outlined
                            : Icons.notifications_outlined,
                      ),
                      title: Text(
                        a.titulo,
                        style: TextStyle(
                          fontWeight: a.leido
                              ? FontWeight.w500
                              : FontWeight.w800,
                        ),
                      ),
                      subtitle: Text(
                        '${a.mensaje}\n${_antiguedad(a.creadoEn)}${a.leido ? '' : ' · Sin leer'}',
                      ),
                      isThreeLine: true,
                      trailing: const Icon(Icons.chevron_right),
                      onTap: () => _abrir(a),
                    ),
                  ),
              ],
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
