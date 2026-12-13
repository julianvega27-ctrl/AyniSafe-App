import 'package:flutter/material.dart';

import '../../aplicacion/aviso.dart';
import '../../aplicacion/reporte_controlador.dart';
import '../../datos/incidentes_repositorio.dart';
import '../componentes/campo_formulario.dart';
import '../componentes/mensaje_accesible.dart';
import '../componentes/tarjeta_mensaje.dart';
import '../tema.dart';

/// Pantalla «Asistente IA para reportar» (RF62, cambio `ajustes-ui-ux-movil`): se abre desde la burbuja
/// «Reporte IA» del paso 1. Escribir no envía nada; solo «Analizar con IA» lo hace. Una sugerencia solo
/// propone: «Usar sugerencia» rellena la categoría y la descripción y vuelve al formulario; nunca
/// envía el reporte ni promete ayuda. Nada de esto bloquea el envío.
class AsistenteReportePantalla extends StatefulWidget {
  const AsistenteReportePantalla({
    super.key,
    required this.controlador,
    this.contactosEmergencia,
  });

  final ReporteControlador controlador;

  /// Contactos aprobados (o su aviso) que la tarjeta destaca en un caso grave.
  final WidgetBuilder? contactosEmergencia;

  @override
  State<AsistenteReportePantalla> createState() =>
      _AsistenteReportePantallaState();
}

class _AsistenteReportePantallaState extends State<AsistenteReportePantalla> {
  late final TextEditingController _texto = TextEditingController(
    text: _c.textoLibre,
  );
  final TextEditingController _edicion = TextEditingController();
  bool _editando = false;

  ReporteControlador get _c => widget.controlador;

  @override
  void dispose() {
    _texto.dispose();
    _edicion.dispose();
    super.dispose();
  }

  Future<void> _analizar() async {
    FocusScope.of(context).unfocus();
    setState(() => _editando = false);
    await _c.pedirSugerencia();
    // Sin asistente en la API: se vuelve al formulario, que muestra el aviso una vez.
    if (mounted && _c.asistenteDesactivado) Navigator.of(context).maybePop();
  }

  void _editar(AsistenteConSugerencia estado) {
    _edicion.text = estado.sugerencia.descripcion;
    setState(() => _editando = true);
  }

  Future<void> _usar() async {
    if (_c.aplicarNecesitaConfirmacion) {
      final reemplazar = await showDialog<bool>(
        context: context,
        builder: (contexto) => AlertDialog(
          title: const Text('¿Reemplazar lo que escribiste?'),
          content: const Text(
            'La sugerencia cambiará la categoría y la descripción. Las respuestas que no correspondan a la nueva categoría se borrarán. La ubicación, las fotos y el teléfono no cambian.',
          ),
          actions: [
            TextButton(
              onPressed: () => Navigator.of(contexto).pop(false),
              child: const Text('Cancelar'),
            ),
            FilledButton(
              onPressed: () => Navigator.of(contexto).pop(true),
              child: const Text('Reemplazar'),
            ),
          ],
        ),
      );
      if (reemplazar != true || !mounted) return;
    }
    _c.aplicarSugerencia();
    if (mounted) Navigator.of(context).pop();
  }

  @override
  Widget build(BuildContext context) {
    final tema = Theme.of(context).textTheme;
    return Scaffold(
      appBar: AppBar(title: const Text('Asistente IA para reportar')),
      body: ListenableBuilder(
        listenable: _c,
        builder: (context, _) {
          final estado = _c.asistente;
          final pidiendo = estado is AsistentePidiendo;
          return SingleChildScrollView(
            padding: const EdgeInsets.all(Espaciado.s2),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                const Text(
                  'Describe lo que pasó y la IA te ayudará a organizar tu reporte.',
                ),
                const SizedBox(height: Espaciado.s2),
                CampoFormulario(
                  etiqueta: 'Cuéntanos qué pasa con tus palabras',
                  controlador: _texto,
                  lineas: 5,
                  largoMaximo: textoLibreMaximo,
                  capitalizacion: TextCapitalization.sentences,
                  ayuda: 'Puedes dictarlo con el micrófono de tu teclado.',
                  error: _c.errorTextoLibre,
                  alCambiar: _c.cambiarTextoLibre,
                ),
                const SizedBox(height: Espaciado.s1),
                FilledButton.icon(
                  key: const Key('ordenarReporte'),
                  onPressed: pidiendo ? null : _analizar,
                  icon: pidiendo
                      ? const SizedBox(
                          width: 18,
                          height: 18,
                          child: CircularProgressIndicator(strokeWidth: 2),
                        )
                      : const Icon(Icons.auto_awesome),
                  label: Text(pidiendo ? 'Analizando…' : 'Analizar con IA'),
                ),
                const SizedBox(height: 4),
                const Text(
                  'Tu texto se envía a un servicio de IA externo y no se guarda. '
                  'No incluyas nombres, teléfonos ni datos de salud.',
                  style: TextStyle(color: Colores.textoSecundario),
                ),
                ...switch (estado) {
                  AsistenteConSugerencia() => [
                    const SizedBox(height: Espaciado.s2),
                    _tarjeta(tema, estado),
                  ],
                  AsistenteSinConexion() => [
                    const SizedBox(height: Espaciado.s1),
                    MensajeAccesible(
                      aviso: const Aviso(
                        TipoAviso.info,
                        textoAsistenteSinConexion,
                      ),
                      etiquetaAccion: 'Reintentar',
                      alAccionar: _analizar,
                    ),
                  ],
                  AsistenteSinSugerencia() => [
                    const SizedBox(height: Espaciado.s1),
                    const MensajeAccesible(
                      aviso: Aviso(TipoAviso.info, textoAsistenteSinSugerencia),
                    ),
                  ],
                  AsistenteLimite(:final texto) => [
                    const SizedBox(height: Espaciado.s1),
                    MensajeAccesible(aviso: Aviso(TipoAviso.error, texto)),
                  ],
                  _ => const <Widget>[],
                },
              ],
            ),
          );
        },
      ),
    );
  }

  /// Tarjeta «Sugerencia de la IA». Solo propone: nunca envía ni promete ayuda.
  Widget _tarjeta(TextTheme tema, AsistenteConSugerencia estado) {
    final s = estado.sugerencia;
    final nombre = switch (_c.categorias) {
      ConsultaObtenida(:final valor) =>
        valor.where((c) => c.id == s.categoriaId).firstOrNull?.nombre,
      _ => null,
    };
    final contactos = widget.contactosEmergencia;
    return Card(
      key: const Key('tarjetaSugerencia'),
      semanticContainer: false,
      color: Colores.fondo,
      child: Padding(
        padding: const EdgeInsets.all(Espaciado.s2),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Semantics(
              header: true,
              liveRegion: true,
              child: Text('Sugerencia de la IA', style: tema.titleMedium),
            ),
            if (s.peligroInmediato) ...[
              const SizedBox(height: Espaciado.s1),
              const TarjetaMensaje(
                icono: Icons.warning_amber_rounded,
                colorIcono: Colores.error,
                child: Text(
                  'Si hay peligro ahora, comunícate primero con un contacto de emergencia.',
                  style: TextStyle(fontWeight: FontWeight.w600),
                ),
              ),
              if (contactos != null) ...[
                const SizedBox(height: Espaciado.s1),
                KeyedSubtree(
                  key: const Key('contactosSugerencia'),
                  child: contactos(context),
                ),
              ],
            ],
            const SizedBox(height: Espaciado.s1),
            Text(
              'Categoría sugerida: ${nombre ?? s.categoriaId}',
              style: tema.titleSmall,
            ),
            const SizedBox(height: 4),
            if (_editando)
              CampoFormulario(
                etiqueta: 'Descripción sugerida',
                controlador: _edicion,
                lineas: 4,
                largoMaximo: descripcionMaxima,
                capitalizacion: TextCapitalization.sentences,
                alCambiar: _c.editarSugerencia,
              )
            else
              Text(s.descripcion),
            const SizedBox(height: Espaciado.s1),
            const Text(
              'Puedes editar antes de enviar.',
              style: TextStyle(color: Colores.textoSecundario),
            ),
            const SizedBox(height: Espaciado.s1),
            if (estado.aplicada)
              const MensajeAccesible(
                aviso: Aviso(
                  TipoAviso.exito,
                  'Sugerencia aplicada. Revísala antes de enviar.',
                ),
              ),
            Wrap(
              spacing: Espaciado.s1,
              runSpacing: Espaciado.s1,
              children: [
                if (!_editando)
                  OutlinedButton.icon(
                    key: const Key('editarSugerencia'),
                    onPressed: () => _editar(estado),
                    icon: const Icon(Icons.edit_outlined),
                    label: const Text('Editar'),
                  ),
                FilledButton.icon(
                  key: const Key('aplicarSugerencia'),
                  onPressed: _usar,
                  icon: const Icon(Icons.check),
                  label: const Text('Usar sugerencia'),
                ),
              ],
            ),
          ],
        ),
      ),
    );
  }
}
