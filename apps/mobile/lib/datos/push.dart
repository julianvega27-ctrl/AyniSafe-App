import 'dart:async';

import 'package:firebase_core/firebase_core.dart';
import 'package:firebase_messaging/firebase_messaging.dart';

/// Push móvil (P8, ADR-008, spec `movil/avisos-alertas`). Solo existe si la app se compila con la
/// configuración de Firebase del proyecto del responsable:
///   flutter run --dart-define=FIREBASE_API_KEY=... --dart-define=FIREBASE_APP_ID=...
///     --dart-define=FIREBASE_SENDER_ID=... --dart-define=FIREBASE_PROJECT_ID=...
/// Sin esos valores no se inicializa Firebase ni se pide permiso: los avisos se consultan en la app.
/// No se incluye `google-services.json` en el repositorio.
abstract interface class PushPuerto {
  /// Pide el permiso (una vez; el sistema recuerda la respuesta) y devuelve el token, o null.
  Future<String?> activar();

  /// Mensajes recibidos con la app abierta: `avisoId` de cada uno.
  Stream<String> get recibidos;

  /// Notificaciones tocadas que abrieron la app: `avisoId` de cada una.
  Stream<String> get abiertos;

  /// Retira el token del dispositivo (al cerrar sesión).
  Future<void> desactivar();
}

const _apiKey = String.fromEnvironment('FIREBASE_API_KEY');
const _appId = String.fromEnvironment('FIREBASE_APP_ID');
const _senderId = String.fromEnvironment('FIREBASE_SENDER_ID');
const _projectId = String.fromEnvironment('FIREBASE_PROJECT_ID');

bool get pushConfigurado =>
    _apiKey.isNotEmpty &&
    _appId.isNotEmpty &&
    _senderId.isNotEmpty &&
    _projectId.isNotEmpty;

/// Inicializa Firebase si hay configuración; null si no la hay o si falla (la app sigue sin push).
Future<PushPuerto?> iniciarPush() async {
  if (!pushConfigurado) return null;
  try {
    await Firebase.initializeApp(
      options: const FirebaseOptions(
        apiKey: _apiKey,
        appId: _appId,
        messagingSenderId: _senderId,
        projectId: _projectId,
      ),
    );
    return PushFirebase(FirebaseMessaging.instance);
  } on Object {
    return null;
  }
}

String? _avisoId(RemoteMessage m) {
  final id = m.data['avisoId'];
  return id is String && id.isNotEmpty ? id : null;
}

class PushFirebase implements PushPuerto {
  PushFirebase(this._fcm);

  final FirebaseMessaging _fcm;

  /// Un aviso puede llegar dos veces ante una respuesta incierta del proveedor: se informa una sola.
  final Set<String> _vistos = {};

  Stream<String> _unicos(Stream<RemoteMessage> origen) => origen
      .map(_avisoId)
      .where((id) => id != null && _vistos.add(id))
      .cast<String>();

  @override
  Future<String?> activar() async {
    try {
      final permiso = await _fcm.requestPermission();
      if (permiso.authorizationStatus == AuthorizationStatus.denied) {
        return null;
      }
      // El backend envia con firebase-admin a tokens de registro (sendEachForMulticast); el envio
      // directo por Installation ID de register()/onRegistered no esta validado con ese SDK.
      // ignore: deprecated_member_use
      return await _fcm.getToken();
    } on Object {
      return null;
    }
  }

  @override
  Stream<String> get recibidos => _unicos(FirebaseMessaging.onMessage);

  /// Incluye la notificación con la que se abrió la app cerrada y las tocadas después.
  @override
  Stream<String> get abiertos async* {
    try {
      final inicial = await _fcm.getInitialMessage();
      final id = inicial == null ? null : _avisoId(inicial);
      if (id != null) yield id;
    } on Object {
      // Sin el mensaje inicial se siguen atendiendo los toques posteriores.
    }
    yield* FirebaseMessaging.onMessageOpenedApp
        .map(_avisoId)
        .where((id) => id != null)
        .cast<String>();
  }

  @override
  Future<void> desactivar() async {
    try {
      // ignore: deprecated_member_use
      await _fcm.deleteToken();
    } on Object {
      // Sin red: el backend ya no usa el token de una sesión cerrada.
    }
  }
}
