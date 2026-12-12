import 'package:flutter/material.dart';

import '../../aplicacion/aviso.dart';
import '../../datos/consultas_guardadas.dart';
import '../../datos/evaluacion.dart';
import '../../datos/incidentes_repositorio.dart';
import '../componentes/boton_principal.dart';
import '../componentes/campo_formulario.dart';
import '../componentes/icono_servicio.dart';
import '../componentes/mensaje_accesible.dart';
import '../componentes/tarjeta_mensaje.dart';
import '../tema.dart';
import '../componentes/fotos_propias.dart';
import 'aclarar_evaluacion_pantalla.dart';
import 'reporte_pantalla.dart' show textoEstadoIncidente;

String _fecha(DateTime d) {
  final l = d.toLocal();
  String dos(int n) => n.toString().padLeft(2, '0');
  return '${dos(l.day)}/${dos(l.month)}/${l.year} ${dos(l.hour)}:${dos(l.minute)}';
}

/// Estado del incidente con texto e icono (nunca solo color).
class EtiquetaEstado extends StatelessWidget {
  const EtiquetaEstado(this.estado, {super.key});
  final String estado;

  @override
  Widget build(BuildContext context) {
    final icono = switch (estado) {
      'REGISTRADO' => Icons.inbox_outlined,
      'EN_REVISION' => Icons.manage_search,
      'EN_ATENCION' => Icons.support_agent,
      'CERRADO' => Icons.task_alt,
      _ => Icons.help_outline,
    };
    // Nunca el rojo de error: un estado no es una falla (DESIGN.md, «tonos de estado»).
    final color = switch (estado) {
      'EN_REVISION' => Colores.acentoMapa,
      'EN_ATENCION' => Colores.aviso,
      'CERRADO' => Colores.exito,
      _ => Colores.textoSecundario,
    };
    return Container(
      padding: const EdgeInsets.symmetric(
        horizontal: Espaciado.s1,
        vertical: 2,
      ),
      decoration: BoxDecoration(
        color: tinte(color),
        borderRadius: BorderRadius.circular(Radios.control),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          ExcludeSemantics(
            child: Icon(
              icono,
              size: MediaQuery.textScalerOf(context).scale(18),
              color: color,
            ),
          ),
          const SizedBox(width: 4),
          Flexible(
            child: Text(
              'Estado: ${textoEstadoIncidente(estado)}',
              style: TextStyle(fontWeight: FontWeight.w600, color: color),
            ),
          ),
        ],
      ),
    );
  }
}

/// Institución responsable, cierre y actuaciones tal como los informa el servidor (P6). La
/// asignación no confirma atención; sin hitos, las actuaciones siguen pendientes.
class BloquePendienteAtencion extends StatelessWidget {
  const BloquePendienteAtencion({
    super.key,
    required this.institucion,
    this.atencion = const AtencionCiudadana(),
    this.conInstitucion = true,
  });

  /// El detalle del autor muestra la institución dentro de su resumen y la omite aquí.
  final bool conInstitucion;
  final InstitucionResponsable institucion;
  final AtencionCiudadana atencion;

  @override
  Widget build(BuildContext context) {
    final cierre = atencion.cierre;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        if (conInstitucion)
          Card(
            child: ListTile(
              leading: const Icon(Icons.account_balance_outlined),
              title: const Text('Institución responsable'),
              subtitle: Text(institucion.nombre ?? 'Pendiente de asignación.'),
            ),
          ),
        if (atencion.coordinacion != null)
          Card(
            key: const Key('coordinacion'),
            child: ListTile(
              leading: const Icon(Icons.link),
              title: Text(atencion.coordinacion!),
              subtitle: const Text(
                'Tu reporte se atiende junto con otro del mismo hecho.',
              ),
            ),
          ),
        if (cierre != null)
          Card(
            key: const Key('cierre'),
            child: ListTile(
              leading: Icon(
                cierre.atendido
                    ? Icons.task_alt
                    : Icons.do_not_disturb_on_outlined,
              ),
              title: Text(cierre.atendido ? 'Atendido' : 'Descartado'),
              subtitle: Text(cierre.resumen),
            ),
          ),
        Card(
          key: const Key('actuaciones'),
          child: atencion.actuaciones.isEmpty
              ? const ListTile(
                  leading: Icon(Icons.timeline),
                  title: Text('Actuaciones'),
                  subtitle: Text('Aún no hay actuaciones registradas.'),
                )
              : Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    const ListTile(
                      leading: Icon(Icons.timeline, color: Colores.principal),
                      title: Text(
                        'Actuaciones',
                        style: TextStyle(fontWeight: FontWeight.w800),
                      ),
                    ),
                    Padding(
                      padding: const EdgeInsets.fromLTRB(
                        Espaciado.s2,
                        0,
                        Espaciado.s2,
                        Espaciado.s2,
                      ),
                      child: Column(
                        children: [
                          for (final (i, a) in atencion.actuaciones.indexed)
                            _HitoLinea(
                              texto: a.texto,
                              fecha: _fecha(a.instante),
                              ultimo: i == atencion.actuaciones.length - 1,
                            ),
                        ],
                      ),
                    ),
                  ],
                ),
        ),
      ],
    );
  }
}

/// Hito de la línea de tiempo: marca verde, línea que lo une con el siguiente, texto y fecha.
class _HitoLinea extends StatelessWidget {
  const _HitoLinea({
    required this.texto,
    required this.fecha,
    required this.ultimo,
  });

  final String texto;
  final String fecha;
  final bool ultimo;

  @override
  Widget build(BuildContext context) => IntrinsicHeight(
    child: Row(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        ExcludeSemantics(
          child: SizedBox(
            width: 28,
            child: Column(
              children: [
                const CircleAvatar(
                  radius: 12,
                  backgroundColor: Colores.exito,
                  child: Icon(Icons.check, size: 16, color: Colors.white),
                ),
                if (!ultimo)
                  const Expanded(
                    child: VerticalDivider(
                      width: 2,
                      thickness: 2,
                      color: Colores.exito,
                    ),
                  ),
              ],
            ),
          ),
        ),
        const SizedBox(width: Espaciado.s2),
        Expanded(
          child: Padding(
            padding: EdgeInsets.only(bottom: ultimo ? 0 : Espaciado.s2),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  texto,
                  style: const TextStyle(fontWeight: FontWeight.w700),
                ),
                Text(
                  fecha,
                  style: const TextStyle(color: Colores.textoSecundario),
                ),
              ],
            ),
          ),
        ),
      ],
    ),
  );
}

/// Tarjeta con título e icono para el detalle del reporte.
class _TarjetaDetalle extends StatelessWidget {
  const _TarjetaDetalle({
    required this.icono,
    required this.titulo,
    required this.hijo,
  });

  final IconData icono;
  final String titulo;
  final Widget hijo;

  @override
  Widget build(BuildContext context) => Card(
    child: Padding(
      padding: const EdgeInsets.all(Espaciado.s2),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              ExcludeSemantics(child: Icon(icono, color: Colores.principal)),
              const SizedBox(width: Espaciado.s1),
              Expanded(
                child: Semantics(
                  header: true,
                  child: Text(
                    titulo,
                    style: Theme.of(context).textTheme.titleMedium?.copyWith(
                      fontWeight: FontWeight.w800,
                      color: Colores.cabecera,
                    ),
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

/// Dato del resumen: cuadro de icono, etiqueta y valor.
class _DatoResumen extends StatelessWidget {
  const _DatoResumen(this.icono, this.etiqueta, this.valor);

  final IconData icono;
  final String etiqueta;
  final String valor;

  @override
  Widget build(BuildContext context) => MergeSemantics(
    child: Row(
      children: [
        CuadroIcono(
          icono: icono,
          color: Colores.principal,
          fondo: Colores.seleccion,
          tamano: 36,
        ),
        const SizedBox(width: Espaciado.s1),
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                etiqueta,
                style: const TextStyle(color: Colores.textoSecundario),
              ),
              Text(valor, style: const TextStyle(fontWeight: FontWeight.w700)),
            ],
          ),
        ),
      ],
    ),
  );
}

/// Evaluación propia del autor (P5.1): sus respuestas con el instante en que las informó, sin
/// presentarlas como estado clínico actual, y la acción para completarlas o aclararlas.
class SeccionEvaluacionPropia extends StatelessWidget {
  const SeccionEvaluacionPropia({
    super.key,
    required this.evaluacion,
    required this.preguntaAtencion,
    required this.alAclarar,
  });

  final EvaluacionPropia evaluacion;
  final bool preguntaAtencion;
  final VoidCallback alAclarar;

  static String _texto(Object? v) => switch (v) {
    null => 'Sin respuesta',
    final Respuesta r => r.texto,
    final SignosVida s => s.texto,
    final CantidadHeridos c => c.esNoSe ? 'No sé' : '${c.valor}',
    _ => '$v',
  };

  @override
  Widget build(BuildContext context) {
    final tema = Theme.of(context).textTheme;
    final r = evaluacion.respuestas;
    final filas = <(IconData, String, Object?)>[
      (Icons.person_outline, '¿Hay heridos?', r.heridos),
      if (preguntaAtencion)
        (
          Icons.add_box_outlined,
          '¿Se necesita atención médica?',
          r.atencionMedica,
        ),
      if (r.heridos == Respuesta.si)
        (Icons.groups_outlined, 'Personas heridas', r.cantidad),
      (Icons.monitor_heart_outlined, 'Signos de vida', r.signosVida),
      (Icons.psychology_outlined, '¿Está consciente?', r.consciente),
      (Icons.water_drop_outlined, '¿Hay sangrado visible?', r.sangrado),
    ];
    return Card(
      key: const Key('evaluacionPropia'),
      semanticContainer: false,
      clipBehavior: Clip.antiAlias,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Container(
            color: Colores.fondoInfo,
            padding: const EdgeInsets.all(Espaciado.s2),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  children: [
                    const CuadroIcono(
                      icono: Icons.local_hospital_outlined,
                      color: Colores.principal,
                      fondo: Colores.seleccion,
                      tamano: 44,
                    ),
                    const SizedBox(width: Espaciado.s1 + 4),
                    Expanded(
                      child: Semantics(
                        header: true,
                        child: Text(
                          'Tu evaluación para SAMU',
                          style: tema.titleMedium?.copyWith(
                            fontWeight: FontWeight.w800,
                            color: Colores.cabecera,
                          ),
                        ),
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: Espaciado.s1),
                Wrap(
                  spacing: Espaciado.s1,
                  runSpacing: 4,
                  crossAxisAlignment: WrapCrossAlignment.center,
                  children: [
                    Container(
                      padding: const EdgeInsets.symmetric(
                        horizontal: Espaciado.s1,
                        vertical: 2,
                      ),
                      decoration: BoxDecoration(
                        color: Colores.seleccion,
                        borderRadius: BorderRadius.circular(999),
                      ),
                      child: const Row(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          ExcludeSemantics(
                            child: Icon(
                              Icons.info_outline,
                              size: 16,
                              color: Colores.principal,
                            ),
                          ),
                          SizedBox(width: 4),
                          Text(
                            'Solo para este reporte',
                            style: TextStyle(fontWeight: FontWeight.w600),
                          ),
                        ],
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 4),
                Text(
                  'Informado el ${_fecha(evaluacion.informadaEn)}. Es lo que observaste entonces, no el estado actual.',
                  style: tema.bodyMedium?.copyWith(
                    color: Colores.textoSecundario,
                  ),
                ),
              ],
            ),
          ),
          Padding(
            padding: const EdgeInsets.all(Espaciado.s2),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                for (final (i, (icono, pregunta, valor)) in filas.indexed) ...[
                  if (i > 0) const Divider(height: Espaciado.s2),
                  MergeSemantics(
                    child: Row(
                      children: [
                        ExcludeSemantics(
                          child: Icon(
                            icono,
                            color: Colores.textoSecundario,
                            size: 22,
                          ),
                        ),
                        const SizedBox(width: Espaciado.s1 + 4),
                        Expanded(child: Text(pregunta)),
                        const SizedBox(width: Espaciado.s1),
                        _FichaRespuesta(_texto(valor)),
                      ],
                    ),
                  ),
                ],
                if (evaluacion.solicitudCompletar) ...[
                  const SizedBox(height: Espaciado.s1),
                  const TarjetaMensaje(
                    icono: Icons.medical_services_outlined,
                    child: Text(
                      'SAMU interviene en este caso. Si puedes, completa lo que sepas sobre la persona más afectada.',
                    ),
                  ),
                  const SizedBox(height: Espaciado.s1),
                  BotonPrincipal(
                    texto: 'Completar evaluación',
                    alPulsar: alAclarar,
                  ),
                ] else if (evaluacion.puedeAclarar) ...[
                  const SizedBox(height: Espaciado.s1),
                  OutlinedButton.icon(
                    onPressed: alAclarar,
                    icon: const Icon(Icons.edit_outlined),
                    label: const Text('Aclarar evaluación'),
                  ),
                ],
              ],
            ),
          ),
        ],
      ),
    );
  }
}

/// Valor de una respuesta como ficha: «Sí» en verde suave, el resto en gris.
class _FichaRespuesta extends StatelessWidget {
  const _FichaRespuesta(this.texto);

  final String texto;

  @override
  Widget build(BuildContext context) {
    final si = texto == 'Sí';
    return Container(
      padding: const EdgeInsets.symmetric(
        horizontal: Espaciado.s2,
        vertical: 4,
      ),
      decoration: BoxDecoration(
        color: si ? Colores.seleccion : Colores.fondo,
        borderRadius: BorderRadius.circular(999),
      ),
      child: Text(
        texto,
        style: TextStyle(
          fontWeight: FontWeight.w700,
          color: si ? Colores.principal : Colores.cabecera,
        ),
      ),
    );
  }
}

/// «Mis reportes» con cuenta (composición de `mine.dart` del origen): historial propio del servidor,
/// del más reciente al más antiguo, con carga por páginas y detalle.
class MisReportesPantalla extends StatefulWidget {
  const MisReportesPantalla({
    super.key,
    required this.repositorio,
    required this.obtenerToken,
    required this.cuandoSesionInvalida,
    this.alReportar,
  });

  final IncidentesRepositorio repositorio;
  final String? Function() obtenerToken;
  final VoidCallback cuandoSesionInvalida;
  final VoidCallback? alReportar;

  @override
  State<MisReportesPantalla> createState() => _MisReportesPantallaState();
}

class _MisReportesPantallaState extends State<MisReportesPantalla> {
  final List<ResumenIncidente> _elementos = [];
  String? _siguiente;
  bool _cargando = false;
  bool _cargado = false;
  Aviso? _error;
  final TextEditingController _busqueda = TextEditingController();
  String? _pestana; // null = Todos

  @override
  void dispose() {
    _busqueda.dispose();
    super.dispose();
  }

  @override
  void initState() {
    super.initState();
    _cargar(reiniciar: true);
  }

  Future<void> _cargar({bool reiniciar = false}) async {
    final token = widget.obtenerToken();
    if (token == null || _cargando) return;
    setState(() {
      _cargando = true;
      _error = null;
    });
    final r = await widget.repositorio.misIncidentes(
      token,
      cursor: reiniciar ? null : _siguiente,
    );
    if (!mounted) return;
    setState(() {
      _cargando = false;
      switch (r) {
        case ConsultaObtenida(:final valor):
          if (reiniciar) _elementos.clear();
          _elementos.addAll(valor.elementos);
          _siguiente = valor.siguiente;
          _cargado = true;
        case ConsultaSesionInvalida():
          widget.cuandoSesionInvalida();
        case ConsultaSinConexion():
          _error = const Aviso(
            TipoAviso.error,
            'Sin conexión. No se pudieron cargar tus reportes.',
          );
        default:
          _error = const Aviso(TipoAviso.error, textoServicioNoDisponible);
      }
    });
  }

  static String _norm(String t) => t.toLowerCase();

  List<ResumenIncidente> get _visibles {
    final q = _norm(_busqueda.text.trim());
    return [
      for (final e in _elementos)
        if ((_pestana == null || e.estado == _pestana) &&
            (q.isEmpty ||
                _norm(e.referencia).contains(q) ||
                _norm(e.categoria).contains(q)))
          e,
    ];
  }

  Widget _pestanas() {
    int n(String? estado) => estado == null
        ? _elementos.length
        : _elementos.where((e) => e.estado == estado).length;
    const defs = <(String?, String)>[
      (null, 'Todos'),
      ('REGISTRADO', 'Registrados'),
      ('EN_REVISION', 'En revisión'),
      ('EN_ATENCION', 'En atención'),
      ('CERRADO', 'Cerrados'),
    ];
    return SingleChildScrollView(
      scrollDirection: Axis.horizontal,
      child: Row(
        children: [
          for (final (estado, texto) in defs) ...[
            ChoiceChip(
              label: Text('$texto (${n(estado)})'),
              selected: _pestana == estado,
              onSelected: (_) => setState(() => _pestana = estado),
            ),
            const SizedBox(width: Espaciado.s1),
          ],
        ],
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final tema = Theme.of(context).textTheme;
    final visibles = _visibles;
    return RefreshIndicator(
      onRefresh: () => _cargar(reiniciar: true),
      child: ListView(
        physics: const AlwaysScrollableScrollPhysics(),
        padding: const EdgeInsets.all(Espaciado.s2),
        children: [
          Semantics(
            header: true,
            child: Text('Mis reportes', style: tema.headlineSmall),
          ),
          const SizedBox(height: Espaciado.s1),
          const Text(
            'Consulta y da seguimiento a los incidentes que registraste con tu cuenta.',
          ),
          const SizedBox(height: Espaciado.s2),
          if (_cargado && _elementos.isNotEmpty) ...[
            TextField(
              controller: _busqueda,
              onChanged: (_) => setState(() {}),
              decoration: const InputDecoration(
                labelText: 'Buscar por referencia o categoría',
                prefixIcon: Icon(Icons.search),
              ),
            ),
            const SizedBox(height: Espaciado.s1),
            _pestanas(),
            const SizedBox(height: Espaciado.s1),
            if (visibles.isEmpty)
              const TarjetaMensaje(
                icono: Icons.search_off,
                child: Text(
                  'No hay reportes cargados que coincidan con tu búsqueda.',
                ),
              ),
          ],
          if (_error != null)
            MensajeAccesible(
              aviso: _error!,
              etiquetaAccion: 'Reintentar',
              alAccionar: () => _cargar(reiniciar: !_cargado),
            ),
          if (!_cargado && _cargando)
            const Center(
              child: CircularProgressIndicator(
                semanticsLabel: 'Cargando tus reportes',
              ),
            ),
          if (_cargado && _elementos.isEmpty)
            TarjetaMensaje(
              icono: Icons.inbox_outlined,
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  const Text(
                    'Aún no tienes reportes registrados con tu cuenta.',
                  ),
                  if (widget.alReportar != null)
                    TextButton(
                      onPressed: widget.alReportar,
                      child: const Text('Reportar un incidente'),
                    ),
                ],
              ),
            ),
          for (final e in visibles)
            Card(
              child: ListTile(
                leading: Builder(
                  builder: (_) {
                    final estilo = estiloCategoria(e.categoriaId);
                    return CuadroIcono(
                      icono: estilo.icono,
                      color: estilo.color,
                      fondo: estilo.fondo,
                      imagen: estilo.imagen,
                    );
                  },
                ),
                title: Text(e.referencia),
                subtitle: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text('${e.categoria} · ${_fecha(e.recibidoEn)}'),
                    EtiquetaEstado(e.estado),
                  ],
                ),
                trailing: const Icon(Icons.chevron_right),
                onTap: () => Navigator.of(context).push<void>(
                  MaterialPageRoute<void>(
                    builder: (_) => DetalleIncidentePantalla(
                      repositorio: widget.repositorio,
                      obtenerToken: widget.obtenerToken,
                      referencia: e.referencia,
                      cuandoSesionInvalida: widget.cuandoSesionInvalida,
                    ),
                  ),
                ),
              ),
            ),
          if (_siguiente != null)
            OutlinedButton(
              onPressed: _cargando ? null : _cargar,
              child: Text(_cargando ? 'Cargando…' : 'Cargar más'),
            ),
          if (_cargado && _elementos.isNotEmpty) ...[
            const SizedBox(height: Espaciado.s2),
            const TarjetaMensaje(
              icono: Icons.lock_outline,
              child: Text(
                'Solo ves los reportes que registraste con tu cuenta.',
              ),
            ),
          ],
        ],
      ),
    );
  }
}

/// Detalle privado del autor (`ReportDetail` del origen) sin datos internos ni de otros informantes.
class DetalleIncidentePantalla extends StatefulWidget {
  const DetalleIncidentePantalla({
    super.key,
    required this.repositorio,
    required this.obtenerToken,
    required this.referencia,
    required this.cuandoSesionInvalida,
  });

  final IncidentesRepositorio repositorio;
  final String? Function() obtenerToken;
  final String referencia;
  final VoidCallback cuandoSesionInvalida;

  @override
  State<DetalleIncidentePantalla> createState() =>
      _DetalleIncidentePantallaState();
}

class _DetalleIncidentePantallaState extends State<DetalleIncidentePantalla> {
  Consulta<DetalleIncidente>? _r;

  @override
  void initState() {
    super.initState();
    _cargar();
  }

  Future<void> _cargar() async {
    final token = widget.obtenerToken();
    if (token == null) return;
    setState(() => _r = null);
    final r = await widget.repositorio.detalle(token, widget.referencia);
    if (!mounted) return;
    if (r is ConsultaSesionInvalida<DetalleIncidente>) {
      Navigator.of(context).pop();
      widget.cuandoSesionInvalida();
      return;
    }
    setState(() => _r = r);
  }

  /// Abre la aclaración y recarga el detalle si se guardó.
  Future<void> _aclarar(DetalleIncidente d, EvaluacionPropia ev) async {
    final guardada = await Navigator.of(context).push<bool>(
      MaterialPageRoute(
        builder: (_) => AclararEvaluacionPantalla(
          repositorio: widget.repositorio,
          obtenerToken: widget.obtenerToken,
          referencia: d.resumen.referencia,
          categoriaId: d.resumen.categoriaId,
          evaluacion: ev,
          cuandoSesionInvalida: widget.cuandoSesionInvalida,
        ),
      ),
    );
    if (guardada == true && mounted) await _cargar();
  }

  @override
  Widget build(BuildContext context) {
    final tema = Theme.of(context).textTheme;
    final r = _r;
    return Scaffold(
      appBar: AppBar(title: const Text('Seguimiento')),
      body: SafeArea(
        child: SingleChildScrollView(
          padding: const EdgeInsets.all(Espaciado.s2),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: switch (r) {
              null => [
                const Center(
                  child: CircularProgressIndicator(
                    semanticsLabel: 'Cargando el detalle',
                  ),
                ),
              ],
              ConsultaObtenida(valor: final d) => [
                Semantics(
                  header: true,
                  child: Text(
                    d.resumen.referencia,
                    style: tema.headlineSmall?.copyWith(
                      fontWeight: FontWeight.w800,
                      color: Colores.cabecera,
                    ),
                  ),
                ),
                const SizedBox(height: 12),
                Card(
                  child: Padding(
                    padding: const EdgeInsets.all(Espaciado.s2),
                    child: Row(
                      children: [
                        CuadroIcono(
                          icono: estiloCategoria(d.resumen.categoriaId).icono,
                          color: Colores.principal,
                          fondo: Colores.seleccion,
                          tamano: 56,
                          imagen: estiloCategoria(d.resumen.categoriaId).imagen,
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
                          child: Align(
                            alignment: Alignment.centerLeft,
                            child: EtiquetaEstado(d.resumen.estado),
                          ),
                        ),
                      ],
                    ),
                  ),
                ),
                _TarjetaDetalle(
                  icono: Icons.description_outlined,
                  titulo: 'Resumen del reporte',
                  hijo: Column(
                    children: [
                      _DatoResumen(
                        Icons.layers_outlined,
                        'Categoría',
                        d.resumen.categoria,
                      ),
                      const Divider(height: Espaciado.s3),
                      _DatoResumen(
                        Icons.event_outlined,
                        'Ocurrió',
                        _fecha(d.ocurridoEn),
                      ),
                      const Divider(height: Espaciado.s3),
                      _DatoResumen(
                        Icons.event_available_outlined,
                        'Recibido',
                        _fecha(d.resumen.recibidoEn),
                      ),
                      const Divider(height: Espaciado.s3),
                      _DatoResumen(
                        Icons.place_outlined,
                        'Distrito',
                        d.resumen.territorio.texto,
                      ),
                      const Divider(height: Espaciado.s3),
                      _DatoResumen(
                        Icons.account_balance_outlined,
                        'Institución responsable',
                        d.institucionResponsable.nombre ??
                            'Pendiente de asignación.',
                      ),
                    ],
                  ),
                ),
                _TarjetaDetalle(
                  icono: Icons.chat_bubble_outline,
                  titulo: 'Descripción',
                  hijo: Text(d.descripcion),
                ),
                BloquePendienteAtencion(
                  institucion: d.institucionResponsable,
                  atencion: d.atencion,
                  conInstitucion: false,
                ),
                if (d.evaluacion case final ev?)
                  SeccionEvaluacionPropia(
                    evaluacion: ev,
                    preguntaAtencion:
                        d.resumen.categoriaId == 'accidente-transito',
                    alAclarar: () => _aclarar(d, ev),
                  ),
                FotosPropias(
                  evidencias: d.evidencias,
                  cargar: (id) async {
                    final token = widget.obtenerToken();
                    if (token == null) return const ConsultaSesionInvalida();
                    return widget.repositorio.fotoPropia(
                      token,
                      d.resumen.referencia,
                      id,
                    );
                  },
                ),
              ],
              ConsultaNoEncontrada() => [
                const MensajeAccesible(
                  aviso: Aviso(
                    TipoAviso.error,
                    'No encontramos este reporte en tu cuenta.',
                  ),
                ),
              ],
              _ => [
                MensajeAccesible(
                  aviso: const Aviso(
                    TipoAviso.error,
                    'No se pudo cargar el detalle.',
                  ),
                  etiquetaAccion: 'Reintentar',
                  alAccionar: _cargar,
                ),
              ],
            },
          ),
        ),
      ),
    );
  }
}

/// Consulta del invitado con referencia y código. Muestra solo estado y resumen ciudadano y permite
/// abrir u olvidar las consultas guardadas en este teléfono.
class ConsultarCodigoPantalla extends StatefulWidget {
  const ConsultarCodigoPantalla({
    super.key,
    required this.repositorio,
    required this.guardadas,
    DateTime Function()? ahora,
  }) : ahora = ahora ?? DateTime.now;

  final IncidentesRepositorio repositorio;
  final ConsultasGuardadas guardadas;
  final DateTime Function() ahora;

  @override
  State<ConsultarCodigoPantalla> createState() =>
      _ConsultarCodigoPantallaState();
}

class _ConsultarCodigoPantallaState extends State<ConsultarCodigoPantalla> {
  final TextEditingController _referencia = TextEditingController();
  final TextEditingController _codigo = TextEditingController();
  List<ConsultaGuardada> _guardadas = const [];
  bool _consultando = false;
  VistaInvitado? _vista;
  Aviso? _aviso;

  @override
  void initState() {
    super.initState();
    _leerGuardadas();
  }

  @override
  void dispose() {
    _referencia.dispose();
    _codigo.dispose();
    super.dispose();
  }

  Future<void> _leerGuardadas() async {
    try {
      final g = await widget.guardadas.listar();
      if (mounted) setState(() => _guardadas = g);
    } on ConsultasGuardadasFallo {
      if (mounted) {
        setState(
          () => _aviso = const Aviso(
            TipoAviso.error,
            'No se pudieron leer las consultas guardadas en este teléfono.',
          ),
        );
      }
    }
  }

  Future<void> _consultar(String referencia, String codigo) async {
    if (referencia.trim().isEmpty || codigo.trim().isEmpty) {
      setState(
        () => _aviso = const Aviso(
          TipoAviso.error,
          'Escribe la referencia y el código.',
        ),
      );
      return;
    }
    setState(() {
      _consultando = true;
      _aviso = null;
      _vista = null;
    });
    final r = await widget.repositorio.consultarInvitado(
      referencia.trim(),
      codigo.trim(),
    );
    if (!mounted) return;
    setState(() {
      _consultando = false;
      switch (r) {
        case ConsultaObtenida(:final valor):
          _vista = valor;
        case ConsultaNoEncontrada():
          _aviso = const Aviso(
            TipoAviso.error,
            'Referencia o código incorrectos.',
          );
        case ConsultaLimite(:final segundos):
          _aviso = Aviso(
            TipoAviso.error,
            textoDeEspera(segundos, widget.ahora()),
          );
        case ConsultaSinConexion():
          _aviso = const Aviso(
            TipoAviso.error,
            'Sin conexión. Revisa tu internet e inténtalo de nuevo.',
          );
        default:
          _aviso = const Aviso(TipoAviso.error, textoServicioNoDisponible);
      }
    });
  }

  Future<void> _olvidar(ConsultaGuardada c) async {
    try {
      await widget.guardadas.olvidar(c.referencia);
    } on ConsultasGuardadasFallo {
      setState(
        () => _aviso = const Aviso(
          TipoAviso.error,
          'No se pudo borrar la consulta guardada.',
        ),
      );
      return;
    }
    if (_vista?.referencia == c.referencia) _vista = null;
    await _leerGuardadas();
  }

  @override
  Widget build(BuildContext context) {
    final tema = Theme.of(context).textTheme;
    final vista = _vista;
    return SingleChildScrollView(
      padding: const EdgeInsets.all(Espaciado.s2),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Semantics(
            header: true,
            child: Text('Consultar con código', style: tema.headlineSmall),
          ),
          const SizedBox(height: Espaciado.s1),
          const Text(
            '¿Reportaste sin cuenta? Consulta con tu referencia y código.',
          ),
          const SizedBox(height: Espaciado.s2),
          if (_guardadas.isNotEmpty) ...[
            Semantics(
              header: true,
              child: Text(
                'Guardadas en este teléfono',
                style: tema.titleMedium,
              ),
            ),
            for (final c in _guardadas)
              Card(
                child: Padding(
                  padding: const EdgeInsets.all(Espaciado.s1),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      ListTile(
                        title: Text(c.referencia),
                        subtitle: Text('Guardada el ${_fecha(c.guardadaEn)}'),
                      ),
                      Wrap(
                        alignment: WrapAlignment.end,
                        spacing: Espaciado.s1,
                        children: [
                          TextButton(
                            onPressed: () => _olvidar(c),
                            child: Text(
                              'Olvidar',
                              semanticsLabel: 'Olvidar ${c.referencia}',
                            ),
                          ),
                          FilledButton.tonal(
                            onPressed: _consultando
                                ? null
                                : () => _consultar(c.referencia, c.codigo),
                            child: Text(
                              'Ver seguimiento',
                              semanticsLabel:
                                  'Ver seguimiento de ${c.referencia}',
                            ),
                          ),
                        ],
                      ),
                    ],
                  ),
                ),
              ),
            const SizedBox(height: Espaciado.s2),
          ],
          CampoFormulario(
            etiqueta: 'Referencia',
            controlador: _referencia,
            capitalizacion: TextCapitalization.characters,
          ),
          const SizedBox(height: Espaciado.s2),
          CampoFormulario(
            etiqueta: 'Código de seguimiento',
            controlador: _codigo,
            capitalizacion: TextCapitalization.characters,
            ayuda:
                'Es el código de 16 caracteres que viste al enviar el reporte.',
          ),
          const SizedBox(height: Espaciado.s2),
          BotonPrincipal(
            texto: 'Consultar',
            cargando: _consultando,
            textoCargando: 'Consultando…',
            alPulsar: () => _consultar(_referencia.text, _codigo.text),
          ),
          if (_aviso != null) ...[
            const SizedBox(height: Espaciado.s2),
            MensajeAccesible(aviso: _aviso!),
          ],
          if (vista != null) ...[
            const SizedBox(height: Espaciado.s2),
            Semantics(
              header: true,
              liveRegion: true,
              child: Text(vista.referencia, style: tema.titleLarge),
            ),
            TarjetaMensaje(child: EtiquetaEstado(vista.estado)),
            Card(
              child: ListTile(
                title: const Text('Categoría'),
                subtitle: Text(vista.categoria),
              ),
            ),
            Card(
              child: ListTile(
                title: const Text('Recibido'),
                subtitle: Text(_fecha(vista.recibidoEn)),
              ),
            ),
            BloquePendienteAtencion(
              institucion: vista.institucionResponsable,
              atencion: vista.atencion,
            ),
          ],
        ],
      ),
    );
  }
}
