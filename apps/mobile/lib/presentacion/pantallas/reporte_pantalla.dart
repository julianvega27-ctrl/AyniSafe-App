import 'package:flutter/material.dart';

import '../../aplicacion/aviso.dart';
import '../../aplicacion/reporte_controlador.dart';
import '../../datos/incidentes_repositorio.dart';
import 'asistente_reporte_pantalla.dart';
import '../componentes/bloque_evaluacion.dart';
import '../componentes/boton_principal.dart';
import '../componentes/campo_formulario.dart';
import '../componentes/mensaje_accesible.dart';
import '../componentes/pregunta_seleccion.dart';
import '../componentes/seccion_fotos.dart';
import '../componentes/selector_punto.dart';
import '../componentes/marca_ayni_safe.dart';
import '../tema.dart';

/// Formulario de reporte (composición de `screens/report.dart` del origen): título, categoría,
/// descripción, cuándo, ubicación con mapa, preguntas para SAMU cuando aplican, evaluación rápida
/// cuando SAMU interviene (P5.1), fotos opcionales (P5.2) y teléfono solo del invitado. Todo lo escrito
/// se conserva ante errores, también lo marcado en un bloque que se oculta. Las fotos se suben después
/// del comprobante y su fallo nunca deshace el reporte.
class ReportePantalla extends StatefulWidget {
  const ReportePantalla({
    super.key,
    required this.controlador,
    required this.cargarContornos,
    this.alVerMisReportes,
    this.alConsultarCodigo,
    this.mostrarTeselas = true,
    this.contactosEmergencia,
  });

  final ReporteControlador controlador;
  final Future<List<ContornoDistrito>> Function() cargarContornos;
  final VoidCallback? alVerMisReportes;
  final VoidCallback? alConsultarCodigo;
  final bool mostrarTeselas;

  /// Contactos aprobados del catálogo verificado (o su aviso de no disponibles), que la tarjeta de
  /// sugerencia destaca en un caso grave. Lo construye el shell; nunca se muestran números fijos.
  final WidgetBuilder? contactosEmergencia;

  @override
  State<ReportePantalla> createState() => _ReportePantallaState();
}

class _ReportePantallaState extends State<ReportePantalla> {
  late final TextEditingController _descripcion = TextEditingController(
    text: widget.controlador.descripcion,
  );
  late final TextEditingController _telefono = TextEditingController(
    text: widget.controlador.telefono,
  );

  ReporteControlador get _c => widget.controlador;

  @override
  void initState() {
    super.initState();
    if (_c.categorias == null) _c.cargarCategorias();
  }

  @override
  void dispose() {
    _descripcion.dispose();
    _telefono.dispose();
    super.dispose();
  }

  /// El controlador puede cambiar la descripción por su cuenta (aplicar o asistente desactivado).
  void _sincronizarDescripcion() {
    if (mounted && _descripcion.text != _c.descripcion) {
      _descripcion.text = _c.descripcion;
    }
  }

  Future<void> _elegirFechaHora() async {
    final ahora = DateTime.now();
    final fecha = await showDatePicker(
      context: context,
      firstDate: ahora.subtract(const Duration(days: 30)),
      lastDate: ahora,
      initialDate: _c.instanteAntes ?? ahora,
      helpText: '¿Qué día ocurrió?',
    );
    if (fecha == null || !mounted) return;
    final hora = await showTimePicker(
      context: context,
      initialTime: TimeOfDay.fromDateTime(_c.instanteAntes ?? ahora),
      helpText: '¿A qué hora ocurrió?',
    );
    if (hora == null) return;
    _c.cambiarInstanteAntes(
      DateTime(fecha.year, fecha.month, fecha.day, hora.hour, hora.minute),
    );
  }

  @override
  Widget build(BuildContext context) {
    return ListenableBuilder(
      listenable: _c,
      builder: (context, _) {
        // El asistente (otra pantalla) puede rellenar la descripción: se refleja al volver.
        if (_descripcion.text != _c.descripcion) {
          WidgetsBinding.instance.addPostFrameCallback(
            (_) => _sincronizarDescripcion(),
          );
        }
        final estado = _c.estado;
        if (estado is EnvioListo) {
          return ComprobanteVista(
            estado: estado,
            esInvitado: estado.comprobante.codigoSeguimiento != null,
            fotos: EstadoFotosVista(controlador: _c),
            alNuevoReporte: () {
              _descripcion.clear();
              _telefono.clear();
              _c.reiniciar();
            },
            alVerMisReportes: widget.alVerMisReportes,
            alConsultarCodigo: widget.alConsultarCodigo,
          );
        }
        return _formulario(context);
      },
    );
  }

  Widget _formulario(BuildContext context) {
    final tema = Theme.of(context).textTheme;
    final enviando = _c.estado is EnvioEnCurso;
    final paso1 = _c.paso == 1;
    // La burbuja solo existe en el paso 1, con cuenta y con el asistente disponible.
    final burbuja = paso1 && _c.muestraAsistente;
    return Stack(
      children: [
        SingleChildScrollView(
          // Margen inferior: la burbuja nunca tapa «Continuar» ni los campos al final.
          padding: EdgeInsets.fromLTRB(
            Espaciado.s2,
            Espaciado.s2,
            Espaciado.s2,
            burbuja ? 96 : Espaciado.s2,
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              const BannerMarca(),
              const SizedBox(height: Espaciado.s2),
              _indicadorPaso(tema),
              const SizedBox(height: Espaciado.s2),
              ...(paso1 ? _paso1(tema, enviando) : _paso2(tema, enviando)),
            ],
          ),
        ),
        if (burbuja)
          Positioned(
            right: Espaciado.s2,
            bottom: Espaciado.s2,
            child: FloatingActionButton.extended(
              key: const Key('burbujaReporteIa'),
              heroTag: null,
              onPressed: enviando ? null : _abrirAsistente,
              icon: const Icon(Icons.auto_awesome),
              label: const Text('Reporte IA'),
            ),
          ),
      ],
    );
  }

  void _abrirAsistente() {
    Navigator.of(context).push<void>(
      MaterialPageRoute<void>(
        builder: (_) => AsistenteReportePantalla(
          controlador: _c,
          contactosEmergencia: widget.contactosEmergencia,
        ),
      ),
    );
  }

  /// «Paso n de 2» con barra de progreso; el estado también se lee, no solo se ve.
  Widget _indicadorPaso(TextTheme tema) {
    final paso = _c.paso;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Text(
          'Paso $paso de 2',
          style: tema.labelLarge?.copyWith(color: Colores.textoSecundario),
        ),
        const SizedBox(height: 4),
        ExcludeSemantics(
          child: LinearProgressIndicator(
            value: paso / 2,
            minHeight: 6,
            borderRadius: BorderRadius.circular(Radios.control),
          ),
        ),
      ],
    );
  }

  List<Widget> _paso1(TextTheme tema, bool enviando) => [
    Semantics(
      header: true,
      child: Text(
        'Nuevo reporte',
        style: tema.headlineSmall?.copyWith(fontWeight: FontWeight.bold),
      ),
    ),
    const SizedBox(height: Espaciado.s1),
    Text(
      _c.esInvitado
          ? 'Cuéntanos qué ocurre. Puedes reportar sin cuenta.'
          : 'Cuéntanos qué ocurre.',
    ),
    const SizedBox(height: Espaciado.s1 + 4),
    const _TarjetaImportante(),
    const SizedBox(height: 18),
    _categoria(),
    const SizedBox(height: Espaciado.s2),
    CampoFormulario(
      etiqueta: _c.esOtraEmergencia
          ? '¿Qué otra emergencia está ocurriendo?'
          : 'Describe lo sucedido',
      controlador: _descripcion,
      lineas: 3,
      largoMaximo: descripcionMaxima,
      capitalizacion: TextCapitalization.sentences,
      error: _c.errores['descripcion'],
      habilitado: !enviando,
      alCambiar: _c.cambiarDescripcion,
    ),
    const SizedBox(height: Espaciado.s1),
    _cuando(tema),
    if (_c.preguntaHeridos) ...[
      const SizedBox(height: Espaciado.s2),
      _preguntas(tema, enviando),
    ],
    if (_c.muestraEvaluacion) ...[
      const SizedBox(height: Espaciado.s2),
      BloqueEvaluacion(
        respuestas: _c.respuestasEvaluacion,
        mostrarCantidad: _c.muestraCantidad,
        habilitado: !enviando,
        alCambiarCantidad: _c.responderCantidad,
        alCambiarSignosVida: _c.responderSignosVida,
        alCambiarConsciente: _c.responderConsciente,
        alCambiarSangrado: _c.responderSangrado,
      ),
    ],
    if (_c.aviso != null) ...[
      const SizedBox(height: Espaciado.s2),
      MensajeAccesible(aviso: _c.aviso!),
    ],
    const SizedBox(height: 18),
    BotonPrincipal(
      texto: 'Continuar',
      icono: Icons.arrow_forward,
      cargando: false,
      alPulsar: _c.continuar,
    ),
  ];

  List<Widget> _paso2(TextTheme tema, bool enviando) => [
    Semantics(
      header: true,
      child: Text(
        'Ubicación y evidencia',
        style: tema.headlineSmall?.copyWith(fontWeight: FontWeight.bold),
      ),
    ),
    const SizedBox(height: Espaciado.s1),
    const Text('Confirma el punto antes de enviar.'),
    const SizedBox(height: Espaciado.s2),
    _ubicacion(tema, enviando),
    const SizedBox(height: Espaciado.s2),
    SeccionFotos(controlador: _c, habilitada: !enviando),
    if (_c.esInvitado) ...[
      const SizedBox(height: Espaciado.s2),
      CampoFormulario(
        etiqueta: 'Teléfono de contacto',
        controlador: _telefono,
        tipoTeclado: TextInputType.phone,
        pistasAutocompletar: const [AutofillHints.telephoneNumber],
        ayuda: 'Obligatorio sin cuenta. Solo lo verá el personal competente de tu caso; no es público ni sirve para consultar el seguimiento.',
        error: _c.errores['telefonoContacto'],
        habilitado: !enviando,
        alCambiar: _c.cambiarTelefono,
      ),
    ],
    if (_c.errores['cuerpo'] != null) ...[
      const SizedBox(height: Espaciado.s1),
      MensajeAccesible(aviso: Aviso(TipoAviso.error, _c.errores['cuerpo']!)),
    ],
    // El resultado del envío (incierto, límite, error) se muestra junto al botón, donde está la
    // persona al pulsarlo; arriba del formulario quedaba fuera de la vista.
    if (_c.aviso != null) ...[
      const SizedBox(height: Espaciado.s2),
      MensajeAccesible(aviso: _c.aviso!),
    ],
    const SizedBox(height: 18),
    BotonPrincipal(
      texto: _c.pendienteDeConfirmar ? 'Reintentar envío' : 'Enviar reporte',
      cargando: enviando,
      alPulsar: _c.enviar,
    ),
    const SizedBox(height: Espaciado.s1),
    TextButton.icon(
      key: const Key('volverPaso1'),
      onPressed: enviando ? null : _c.volverAlPaso1,
      icon: const Icon(Icons.arrow_back),
      label: const Text('Volver al paso 1'),
    ),
    const SizedBox(height: Espaciado.s1),
  ];

  Widget _categoria() {
    final categorias = _c.categorias;
    return switch (categorias) {
      null => const LinearProgressIndicator(
        semanticsLabel: 'Cargando categorías',
      ),
      // Se recrea al aplicar una sugerencia: `initialValue` solo se lee al construirlo.
      ConsultaObtenida(:final valor) => KeyedSubtree(
        key: ValueKey('categoria-${_c.aplicaciones}'),
        child: DropdownButtonFormField<String>(
          key: const Key('reporteCategoria'),
          initialValue: _c.categoriaId,
          isExpanded: true,
          decoration: InputDecoration(
            labelText: 'Categoría',
            error: _c.errores['categoriaId'] == null
                ? null
                : _ErrorCampo(_c.errores['categoriaId']!),
          ),
          items: [
            for (final c in valor)
              DropdownMenuItem(value: c.id, child: Text(c.nombre)),
          ],
          onChanged: _c.estado is EnvioEnCurso ? null : _c.elegirCategoria,
        ),
      ),
      _ => MensajeAccesible(
        aviso: const Aviso(TipoAviso.error, 'No se cargaron las categorías.'),
        etiquetaAccion: 'Reintentar',
        alAccionar: _c.cargarCategorias,
      ),
    };
  }

  Widget _cuando(TextTheme tema) {
    final antes = _c.instanteAntes;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Text('¿Cuándo ocurrió?', style: tema.titleSmall),
        const SizedBox(height: Espaciado.s1),
        SegmentedButton<ModoOcurrencia>(
          segments: const [
            ButtonSegment(value: ModoOcurrencia.ahora, label: Text('Ahora')),
            ButtonSegment(value: ModoOcurrencia.antes, label: Text('Antes')),
          ],
          selected: {_c.modo},
          onSelectionChanged: (s) => _c.cambiarModo(s.first),
        ),
        if (_c.modo == ModoOcurrencia.antes) ...[
          const SizedBox(height: Espaciado.s1),
          OutlinedButton.icon(
            onPressed: _elegirFechaHora,
            icon: const Icon(Icons.event_outlined),
            label: Text(
              antes == null
                  ? 'Elegir fecha y hora'
                  : 'Ocurrió el ${_fecha(antes)}',
            ),
          ),
        ],
        if (_c.errores['ocurrencia'] != null)
          _ErrorCampo(_c.errores['ocurrencia']!),
      ],
    );
  }

  Widget _ubicacion(TextTheme tema, bool enviando) {
    final punto = _c.punto;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Text('¿Dónde ocurrió?', style: tema.titleSmall),
        const SizedBox(height: 4),
        const Text('Puedes marcar otro punto en el mapa.'),
        const SizedBox(height: Espaciado.s1),
        OutlinedButton.icon(
          onPressed: enviando || _c.buscandoUbicacion
              ? null
              : _c.usarMiUbicacion,
          icon: _c.buscandoUbicacion
              ? const SizedBox(
                  width: 18,
                  height: 18,
                  child: CircularProgressIndicator(strokeWidth: 2),
                )
              : const Icon(Icons.my_location),
          label: Text(
            _c.buscandoUbicacion
                ? 'Buscando tu ubicación…'
                : 'Usar mi ubicación',
          ),
        ),
        if (_c.avisoUbicacion != null) ...[
          const SizedBox(height: Espaciado.s1),
          MensajeAccesible(aviso: Aviso(TipoAviso.info, _c.avisoUbicacion!)),
        ],
        if (punto != null)
          Card(
            margin: const EdgeInsets.only(top: Espaciado.s1),
            color: Colores.fondoExito,
            child: ListTile(
              leading: const Icon(Icons.location_on, color: Colores.exito),
              title: Text(
                punto.manual
                    ? 'Punto elegido en el mapa'
                    : 'Punto de tu ubicación',
              ),
              subtitle: Text(
                punto.precisionM == null
                    ? 'Listo para enviar. El distrito lo calcula el servidor.'
                    : 'Precisión estimada: ${punto.precisionM!.toStringAsFixed(0)} m. El distrito lo calcula el servidor.',
              ),
            ),
          )
        else
          const Padding(
            padding: EdgeInsets.only(top: Espaciado.s1),
            child: Text(
              'Toca el mapa para marcar el punto.',
              style: TextStyle(
                fontWeight: FontWeight.w600,
                color: Colores.principal,
              ),
            ),
          ),
        const SizedBox(height: Espaciado.s1),
        SelectorPunto(
          punto: punto,
          candidato: _c.candidato,
          alMarcar: enviando ? (_, _) {} : _c.marcarEnMapa,
          cargarContornos: widget.cargarContornos,
          mostrarTeselas: widget.mostrarTeselas,
        ),
        if (_c.candidato != null) ...[
          const SizedBox(height: Espaciado.s1),
          FilledButton.tonalIcon(
            onPressed: enviando ? null : _c.confirmarPunto,
            icon: const Icon(Icons.check),
            label: const Text('Confirmar este punto'),
          ),
        ],
        if (_c.errores['punto'] != null) _ErrorCampo(_c.errores['punto']!),
      ],
    );
  }

  Widget _preguntas(TextTheme tema, bool enviando) {
    return Card(
      key: const Key('preguntasSamu'),
      // Sin contenedor semántico: el título es el único encabezado (antes se fusionaba toda la tarjeta).
      semanticContainer: false,
      child: Padding(
        padding: const EdgeInsets.all(Espaciado.s2),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Semantics(
              header: true,
              child: Text(
                'Preguntas para la atención médica',
                style: tema.titleMedium,
              ),
            ),
            const Text('Responde lo que sepas. «No sé» no impide enviar.'),
            const SizedBox(height: Espaciado.s2),
            PreguntaSeleccion<Respuesta>(
              key: const Key('preguntaHeridos'),
              titulo: '¿Hay heridos?',
              opciones: opcionesRespuesta,
              valor: _c.heridos,
              habilitada: !enviando,
              alResponder: _c.responderHeridos,
            ),
            if (_c.preguntaAtencion) ...[
              const SizedBox(height: Espaciado.s2),
              PreguntaSeleccion<Respuesta>(
                key: const Key('preguntaAtencion'),
                opciones: opcionesRespuesta,
                titulo: '¿Se necesita atención médica?',
                valor: _c.atencionMedica,
                habilitada: !enviando,
                alResponder: _c.responderAtencion,
              ),
            ],
          ],
        ),
      ),
    );
  }
}

String _fecha(DateTime d) {
  String dos(int n) => n.toString().padLeft(2, '0');
  return '${dos(d.day)}/${dos(d.month)}/${d.year} a las ${dos(d.hour)}:${dos(d.minute)}';
}

class _ErrorCampo extends StatelessWidget {
  const _ErrorCampo(this.texto);
  final String texto;

  @override
  Widget build(BuildContext context) => Semantics(
    liveRegion: true,
    child: Padding(
      padding: const EdgeInsets.only(top: 4),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          ExcludeSemantics(
            child: Icon(
              Icons.error_outline,
              size: MediaQuery.textScalerOf(context).scale(20),
              color: Colores.error,
            ),
          ),
          const SizedBox(width: Espaciado.s1),
          Expanded(
            child: Text(
              texto,
              style: const TextStyle(
                fontSize: 14,
                color: Colores.error,
                fontWeight: FontWeight.w600,
              ),
            ),
          ),
        ],
      ),
    ),
  );
}

/// Comprobante tras la confirmación del servidor. El código del invitado se muestra una sola vez.
class ComprobanteVista extends StatelessWidget {
  const ComprobanteVista({
    super.key,
    required this.estado,
    required this.esInvitado,
    required this.alNuevoReporte,
    this.alVerMisReportes,
    this.alConsultarCodigo,
    this.fotos,
  });

  /// Estado de las fotos adjuntas (P5.2); el reporte ya está registrado aunque fallen.
  final Widget? fotos;
  final EnvioListo estado;
  final bool esInvitado;
  final VoidCallback alNuevoReporte;
  final VoidCallback? alVerMisReportes;
  final VoidCallback? alConsultarCodigo;

  @override
  Widget build(BuildContext context) {
    final c = estado.comprobante;
    final tema = Theme.of(context).textTheme;
    return SingleChildScrollView(
      padding: const EdgeInsets.all(Espaciado.s2),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Semantics(
            header: true,
            liveRegion: true,
            child: Text(
              'Reporte registrado',
              style: tema.headlineSmall?.copyWith(fontWeight: FontWeight.bold),
            ),
          ),
          const SizedBox(height: Espaciado.s1),
          Card(
            color: Colores.fondoExito,
            child: Padding(
              padding: const EdgeInsets.all(Espaciado.s2),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  const Row(
                    children: [
                      Icon(Icons.check_circle_outline, color: Colores.exito),
                      SizedBox(width: Espaciado.s1),
                      Expanded(
                        child: Text(
                          'El servidor confirmó tu reporte.',
                          style: TextStyle(fontWeight: FontWeight.bold),
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: Espaciado.s1),
                  SelectableText('Referencia: ${c.referencia}'),
                  Text('Estado: ${_estado(c.estado)}'),
                  Text('Recibido: ${_fecha(c.recibidoEn.toLocal())}'),
                  Text(c.territorio.texto),
                ],
              ),
            ),
          ),
          if (c.codigoSeguimiento != null) ...[
            const SizedBox(height: Espaciado.s2),
            Card(
              child: Padding(
                padding: const EdgeInsets.all(Espaciado.s2),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Semantics(
                      header: true,
                      child: Text(
                        'Tu código de seguimiento',
                        style: tema.titleMedium,
                      ),
                    ),
                    const SizedBox(height: Espaciado.s1),
                    SelectableText(
                      c.codigoSeguimiento!,
                      style: tema.headlineSmall?.copyWith(
                        fontWeight: FontWeight.bold,
                        letterSpacing: 1.5,
                      ),
                    ),
                    const SizedBox(height: Espaciado.s1),
                    const Text(
                      'Es la única forma de consultar el seguimiento sin cuenta. No se volverá a mostrar ni puede recuperarse con tu teléfono.',
                    ),
                    const SizedBox(height: Espaciado.s1),
                    MensajeAccesible(
                      aviso: estado.codigoGuardado
                          ? const Aviso(
                              TipoAviso.exito,
                              'Lo guardamos de forma segura en este teléfono, en «Consultar con código».',
                            )
                          : const Aviso(
                              TipoAviso.error,
                              'No pudimos guardarlo en este teléfono. Anótalo antes de salir.',
                            ),
                    ),
                  ],
                ),
              ),
            ),
          ],
          if (fotos != null) ...[const SizedBox(height: Espaciado.s2), fotos!],
          const SizedBox(height: Espaciado.s2),
          if (esInvitado && alConsultarCodigo != null)
            OutlinedButton.icon(
              onPressed: alConsultarCodigo,
              icon: const Icon(Icons.manage_search),
              label: const Text('Consultar seguimiento'),
            ),
          if (!esInvitado && alVerMisReportes != null)
            OutlinedButton.icon(
              onPressed: alVerMisReportes,
              icon: const Icon(Icons.history),
              label: const Text('Ver Mis reportes'),
            ),
          const SizedBox(height: Espaciado.s1),
          FilledButton.icon(
            onPressed: alNuevoReporte,
            icon: const Icon(Icons.add_location_alt_outlined),
            label: const Text('Hacer otro reporte'),
          ),
        ],
      ),
    );
  }
}

String _estado(String estado) => switch (estado) {
  'REGISTRADO' => 'Registrado',
  'EN_REVISION' => 'En revisión',
  'EN_ATENCION' => 'En atención',
  'CERRADO' => 'Cerrado',
  _ => estado,
};

/// Texto visible de un estado del incidente (compartido con el seguimiento).
String textoEstadoIncidente(String estado) => _estado(estado);

/// Aviso «Importante» en tono menta (distinto de las tarjetas blancas), con escudo de verificación.
class _TarjetaImportante extends StatelessWidget {
  const _TarjetaImportante();

  @override
  Widget build(BuildContext context) => Container(
    padding: const EdgeInsets.all(Espaciado.s2),
    decoration: BoxDecoration(
      color: Colores.seleccion,
      border: Border.all(color: Colores.indicador),
      borderRadius: BorderRadius.circular(Radios.control),
    ),
    child: Row(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        const ExcludeSemantics(
          child: Icon(Icons.verified_user_outlined, color: Colores.principal),
        ),
        const SizedBox(width: Espaciado.s1 + 4),
        Expanded(
          child: Text.rich(
            const TextSpan(
              children: [
                TextSpan(
                  text: 'Importante: ',
                  style: TextStyle(fontWeight: FontWeight.w800),
                ),
                TextSpan(
                  text: 'reportar no reemplaza una llamada de emergencia. Si hay peligro inmediato, abre Contactos.',
                ),
              ],
            ),
            style: const TextStyle(color: Colores.cabecera),
          ),
        ),
      ],
    ),
  );
}
