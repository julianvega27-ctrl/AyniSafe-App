import 'package:flutter/foundation.dart';

import '../datos/alertas_repositorio.dart';
import '../datos/incidentes_repositorio.dart'
    show ConsultaObtenida, ConsultaSesionInvalida;

/// Contador de avisos no leídos del Drawer (P8). Se consulta al abrir la app, al volver a primer plano y
/// al entrar en Avisos; no hay sondeo en segundo plano. Sin respuesta, el contador queda desconocido
/// (null): nunca se muestra un cero inventado.
class AvisosControlador extends ChangeNotifier {
  AvisosControlador({
    required this.repositorio,
    required this.obtenerToken,
    required this.cuandoSesionInvalida,
  });

  final AlertasRepositorio repositorio;
  final String? Function() obtenerToken;
  final VoidCallback cuandoSesionInvalida;

  int? _noLeidos;
  bool _descartado = false;
  int? get noLeidos => _noLeidos;

  Future<void> refrescar() async {
    final token = obtenerToken();
    if (token == null) return;
    final r = await repositorio.contador(token);
    if (_descartado) return;
    if (r is ConsultaSesionInvalida<int>) {
      cuandoSesionInvalida();
      return;
    }
    _noLeidos = r is ConsultaObtenida<int> ? r.valor : null;
    notifyListeners();
  }

  @override
  void dispose() {
    _descartado = true;
    super.dispose();
  }
}
