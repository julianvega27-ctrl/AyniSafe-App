import '../../datos/evidencias.dart';
import '../../datos/push.dart';
import '../../datos/selector_fotos.dart';

import 'dart:async';

import 'package:flutter/material.dart';
import 'package:uuid/uuid.dart';

import '../../aplicacion/avisos_controlador.dart';
import '../../aplicacion/perfil_controlador.dart';
import '../../aplicacion/reporte_controlador.dart';
import '../../aplicacion/sesion_controlador.dart';
import '../../datos/auth_repositorio.dart';
import '../componentes/bloque_contactos.dart';
import '../componentes/conoce_ayni_safe.dart';
import '../componentes/contenido_cargado.dart';
import '../componentes/icono_servicio.dart';
import '../pantallas/mapa_pantalla.dart';
import '../pantallas/acceso_pantalla.dart';
import '../pantallas/alertas_pantalla.dart';
import '../pantallas/avisos_pantalla.dart';
import '../pantallas/inicio_pantalla.dart';
import '../pantallas/perfil_pantalla.dart';
import '../pantallas/reporte_pantalla.dart';
import '../pantallas/seguimiento_pantallas.dart';
import '../servicios.dart';
import '../tema.dart';
import 'destinos.dart';

/// Navegación ciudadana del origen (`CitizenShell`): AppBar con acceso a la cuenta, Drawer y barra
/// inferior Inicio/Reportar/Mapa/Contactos. Tiene dos variantes:
///
/// * pública (`SesionAnonima`): sin perfil ni historial; la cuenta abre el acceso y registro vigentes;
/// * autenticada (`SesionAutenticada`): agrega perfil y Mis reportes.
///
/// La app crea una instancia distinta por variante y persona, de modo que al cerrar sesión, vencer o
/// cambiar de persona se descarta la pila y el estado privado. El estado de cada destino se conserva
/// mientras dura la instancia; el retroceso desde otro destino vuelve a Inicio.
class ShellCiudadano extends StatefulWidget {
  const ShellCiudadano({
    super.key,
    required this.sesion,
    required this.estado,
    required this.repositorio,
    this.ahora,
  });

  final SesionControlador sesion;

  /// `SesionAnonima` o `SesionAutenticada`.
  final EstadoSesion estado;
  final AuthRepositorio repositorio;
  final DateTime Function()? ahora;

  @override
  State<ShellCiudadano> createState() => _ShellCiudadanoState();
}

class _ShellCiudadanoState extends State<ShellCiudadano>
    with WidgetsBindingObserver {
  late Destino _actual;

  /// P8: contador de avisos no leídos (solo con sesión) y visitas a Avisos (cada visita vuelve a leer).
  AvisosControlador? _avisos;
  int _visitasAvisos = 0;

  /// P8: distrito con que se abre el mapa desde un aviso preventivo.
  String? _distritoMapa;

  /// P8 (push): suscripciones a mensajes y token registrado para esta sesión.
  final List<StreamSubscription<String>> _push = [];
  PushPuerto? _pushActivo;

  /// Destinos ya abiertos: se construyen al visitarlos (sin consultas anticipadas) y luego conservan
  /// su estado.
  final Set<Destino> _visitados = {};
  PerfilControlador? _perfil;

  /// Formulario de reporte: vive con el shell, de modo que cambiar de destino no pierde lo escrito.
  /// Con sesión envía con la cuenta; sin sesión, como invitado.
  ReporteControlador? _reporte;

  /// Cambia al volver a Inicio: los últimos reportes se vuelven a leer sin perder el estado de Inicio.
  int _visitasInicio = 0;

  UsuarioSesion? get _usuario => switch (widget.estado) {
    SesionAutenticada(:final usuario) => usuario,
    _ => null,
  };

  @override
  void initState() {
    super.initState();
    final estado = widget.estado;
    // Sin sesión y con un aviso que pide ingresar (vencida, contraseña nueva) se abre la cuenta, como
    // el origen; tras un cierre voluntario se vuelve a Inicio con el aviso.
    _actual =
        estado is SesionAnonima && estado.aviso != null && !estado.porCierre
        ? Destino.cuenta
        : Destino.inicio;
    _visitados.add(_actual);
    WidgetsBinding.instance.addObserver(this);
  }

  /// Al volver a primer plano se actualiza el contador; no hay consultas en segundo plano.
  @override
  void didChangeAppLifecycleState(AppLifecycleState estado) {
    if (estado == AppLifecycleState.resumed) _avisos?.refrescar();
  }

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    // El perfil vive en memoria mientras exista el shell autenticado: se descarta al salir.
    if (_usuario != null) {
      _perfil ??= PerfilControlador(
        repositorio: Servicios.of(context).perfil,
        obtenerToken: () => widget.sesion.token,
        cuandoSesionInvalida: widget.sesion.alSesionInvalida,
        cuandoCambiaUsuario: widget.sesion.actualizarUsuario,
      );
      if (_avisos == null) {
        _avisos = AvisosControlador(
          repositorio: Servicios.of(context).alertas,
          obtenerToken: () => widget.sesion.token,
          cuandoSesionInvalida: widget.sesion.alSesionInvalida,
        );
        // Al abrir la app con sesión.
        _avisos!.refrescar();
        _activarPush();
      }
    }
  }

  ReporteControlador _controladorReporte() => _reporte ??= ReporteControlador(
    repositorio: Servicios.of(context).incidentes,
    ubicacion: Servicios.of(context).ubicacion,
    guardadas: Servicios.of(context).consultasGuardadas,
    obtenerToken: () => _usuario == null ? null : widget.sesion.token,
    nuevaClave: () => const Uuid().v4(),
    cuandoSesionInvalida: widget.sesion.alSesionInvalida,
    ahora: widget.ahora,
    selector: Servicios.of(context).selectorFotos ?? SelectorFotosSistema(),
    permisos: Servicios.of(context).permisosCarga ?? PermisosCargaSeguros(),
  );

  /// Con push configurado: pide el permiso, registra el token ligado a la sesión y actualiza el contador
  /// al recibir un aviso; tocar la notificación abre Avisos. Sin Firebase no hace nada.
  Future<void> _activarPush() async {
    final push = Servicios.of(context).push;
    final alertas = Servicios.of(context).alertas;
    if (push == null || _pushActivo != null) return;
    _pushActivo = push;
    _push
      ..add(push.recibidos.listen((_) => _avisos?.refrescar()))
      ..add(
        push.abiertos.listen((_) {
          if (mounted) _navegar(Destino.avisos);
        }),
      );
    final tokenPush = await push.activar();
    final sesion = widget.sesion.token;
    if (tokenPush != null && sesion != null && mounted) {
      await alertas.registrarDispositivo(sesion, tokenPush, 'android');
    }
  }

  @override
  void dispose() {
    for (final s in _push) {
      s.cancel();
    }
    // Al cerrar o cambiar de sesión se retira el token del dispositivo; el backend tampoco usa los de
    // una sesión cerrada.
    _pushActivo?.desactivar();
    WidgetsBinding.instance.removeObserver(this);
    _avisos?.dispose();
    _perfil?.dispose();
    _reporte?.dispose();
    super.dispose();
  }

  void _navegar(Destino destino) {
    // Mis reportes requiere sesión: sin ella se ofrece la cuenta (sin consultar historial).
    if ((destino == Destino.misReportes || destino == Destino.avisos) &&
        _usuario == null) {
      destino = Destino.cuenta;
    }
    if (destino == Destino.cuenta && _usuario != null) {
      _abrirPerfil();
      return;
    }
    setState(() {
      // Volver a Inicio vuelve a leer los últimos reportes (p. ej., tras enviar uno).
      if (destino == Destino.inicio && _actual != Destino.inicio) {
        _visitasInicio += 1;
      }
      if (destino == Destino.avisos && _actual != Destino.avisos) {
        _visitasAvisos += 1;
      }
      _actual = destino;
      _visitados.add(destino);
    });
  }

  void _abrirPerfil() {
    Navigator.of(context).push<void>(
      MaterialPageRoute<void>(
        builder: (contextoPerfil) => PerfilPantalla(
          controlador: _perfil!,
          sesion: widget.sesion,
          alAbrirAlertas: () {
            Navigator.of(contextoPerfil).pop();
            _navegar(Destino.alertas);
          },
        ),
      ),
    );
  }

  /// Destinos visibles en el Drawer según la variante.
  List<Destino> get _destinosMenu => [
    Destino.inicio,
    Destino.reportar,
    Destino.mapa,
    Destino.contactos,
    if (_usuario != null) Destino.avisos,
    Destino.alertas,
    Destino.informacion,
    Destino.cuenta,
    if (_usuario != null) Destino.misReportes,
    Destino.consultarCodigo,
  ];

  String _tituloMenu(Destino d) => d == Destino.cuenta
      ? (_usuario == null ? 'Iniciar sesión o crear cuenta' : 'Perfil')
      : d.titulo;

  Widget _pagina(Destino destino) => switch (destino) {
    Destino.inicio => InicioPantalla(
      visitas: _visitasInicio,
      usuario: _usuario,
      alNavegar: _navegar,
      obtenerToken: () => _usuario == null ? null : widget.sesion.token,
      cuandoSesionInvalida: widget.sesion.alSesionInvalida,
      aviso: switch (widget.estado) {
        SesionAnonima(:final aviso, porCierre: true) => aviso,
        _ => null,
      },
    ),
    Destino.reportar => ReportePantalla(
      controlador: _controladorReporte(),
      cargarContornos: Servicios.of(context).incidentes.contornos,
      mostrarTeselas: Servicios.of(context).mostrarTeselas,
      alVerMisReportes: () => _navegar(Destino.misReportes),
      alConsultarCodigo: () => _navegar(Destino.consultarCodigo),
      // Caso grave del asistente: solo los contactos del catálogo verificado (decisión del 08/12/2026).
      contactosEmergencia: (_) => ContenidoCargado(
        constructor: (_, contenido) => BloqueContactos(contenido: contenido),
      ),
    ),
    Destino.mapa => MapaPantalla(
      key: ValueKey('mapa-${_distritoMapa ?? ''}'),
      distritoInicial: _distritoMapa,
      incidentes: Servicios.of(context).incidentes,
      ubicacion: Servicios.of(context).ubicacion,
      mostrarTeselas: Servicios.of(context).mostrarTeselas,
    ),
    Destino.contactos => const _Contactos(),
    Destino.alertas => AlertasPantalla(
      repositorio: Servicios.of(context).alertas,
      incidentes: Servicios.of(context).incidentes,
      ubicacion: Servicios.of(context).ubicacion,
      obtenerToken: () => _usuario == null ? null : widget.sesion.token,
      cuandoSesionInvalida: widget.sesion.alSesionInvalida,
      alIniciarSesion: () => _navegar(Destino.cuenta),
      ahora: widget.ahora,
    ),
    Destino.avisos => AvisosPantalla(
      key: ValueKey('avisos-$_visitasAvisos'),
      repositorio: Servicios.of(context).alertas,
      incidentes: Servicios.of(context).incidentes,
      obtenerToken: () => widget.sesion.token,
      cuandoSesionInvalida: widget.sesion.alSesionInvalida,
      contador: _avisos!,
      ahora: widget.ahora,
      alAbrirMapa: (distrito) {
        setState(() => _distritoMapa = distrito);
        _navegar(Destino.mapa);
      },
    ),
    Destino.informacion => const _Informacion(),
    Destino.cuenta => AccesoPantalla(
      key: const ValueKey('acceso'),
      repositorio: widget.repositorio,
      sesion: widget.sesion,
      avisoDeSesion: switch (widget.estado) {
        SesionAnonima(:final aviso, porCierre: false) => aviso,
        _ => null,
      },
      ahora: widget.ahora,
    ),
    Destino.misReportes => MisReportesPantalla(
      repositorio: Servicios.of(context).incidentes,
      obtenerToken: () => widget.sesion.token,
      cuandoSesionInvalida: widget.sesion.alSesionInvalida,
      alReportar: () => _navegar(Destino.reportar),
    ),
    Destino.consultarCodigo => ConsultarCodigoPantalla(
      repositorio: Servicios.of(context).incidentes,
      guardadas: Servicios.of(context).consultasGuardadas,
      ahora: widget.ahora,
    ),
  };

  @override
  Widget build(BuildContext context) {
    final usuario = _usuario;
    return PopScope(
      canPop: _actual == Destino.inicio,
      onPopInvokedWithResult: (volvio, _) {
        if (volvio) return;
        // En el paso 2 del reporte, atrás vuelve al paso 1 sin perder lo escrito.
        if (_actual == Destino.reportar && _reporte?.paso == 2) {
          _reporte!.volverAlPaso1();
        } else {
          _navegar(Destino.inicio);
        }
      },
      child: Scaffold(
        appBar: AppBar(
          title: Text(_actual.titulo),
          actions: [
            Padding(
              padding: const EdgeInsets.only(right: 12),
              child: Center(
                // Con texto ampliado el nombre se recorta: la cabecera no desborda en pantallas estrechas.
                child: ConstrainedBox(
                  constraints: BoxConstraints(
                    maxWidth: MediaQuery.sizeOf(context).width * 0.5,
                  ),
                  // Aspecto del ActionChip del origen (borde, radio 8, punto de color) con un alto de
                  // 48: el chip de Material mide 32-36 y no alcanza el objetivo táctil de AyniSafe.
                  child: Tooltip(
                    message: usuario == null
                        ? 'Iniciar sesión o crear cuenta'
                        : 'Abrir perfil',
                    child: OutlinedButton.icon(
                      onPressed: () => _navegar(Destino.cuenta),
                      style: OutlinedButton.styleFrom(
                        minimumSize: const Size(
                          alturaMinimaControl,
                          alturaMinimaControl,
                        ),
                        padding: const EdgeInsets.symmetric(horizontal: 12),
                        shape: RoundedRectangleBorder(
                          borderRadius: BorderRadius.circular(8),
                        ),
                        side: BorderSide(
                          color: Theme.of(context).colorScheme.outlineVariant,
                        ),
                        foregroundColor: Theme.of(context)
                            .colorScheme
                            .onSurface,
                        textStyle: Theme.of(context).textTheme.labelLarge,
                      ),
                      icon: const Icon(
                        Icons.circle,
                        size: 10,
                        color: Colores.semilla,
                      ),
                      label: Text(
                        usuario?.nombre ?? 'Sin cuenta',
                        overflow: TextOverflow.ellipsis,
                        // Anuncia la acción además del nombre visible.
                        semanticsLabel: usuario == null
                            ? 'Sin cuenta. Iniciar sesión o crear cuenta'
                            : 'Abrir perfil de ${usuario.nombre}',
                      ),
                    ),
                  ),
                ),
              ),
            ),
          ],
        ),
        drawer: Drawer(
          child: SafeArea(
            child: Column(
              children: [
                Container(
                  width: double.infinity,
                  padding: const EdgeInsets.all(Espaciado.s3),
                  decoration: const BoxDecoration(
                    gradient: LinearGradient(
                      colors: [Colores.cabecera, Colores.semilla],
                    ),
                  ),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      ExcludeSemantics(
                        child: Container(
                          width: 56,
                          height: 56,
                          decoration: BoxDecoration(
                            color: Colors.white,
                            borderRadius: BorderRadius.circular(16),
                          ),
                          child: Image.asset('assets/logo.png'),
                        ),
                      ),
                      const SizedBox(height: 12),
                      const Text(
                        'AyniSafe',
                        style: TextStyle(
                          color: Colors.white,
                          fontWeight: FontWeight.bold,
                          fontSize: 24,
                        ),
                      ),
                      const Text(
                        'Cuidarnos es tarea de todos',
                        style: TextStyle(color: Colors.white),
                      ),
                    ],
                  ),
                ),
                const Divider(),
                Expanded(
                  child: SingleChildScrollView(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.stretch,
                      children: [
                        for (final d in _destinosMenu)
                          ListTile(
                            leading: Icon(d.icono),
                            title: Text(_tituloMenu(d)),
                            trailing: d == Destino.avisos
                                ? _ContadorAvisos(controlador: _avisos)
                                : null,
                            selected: _actual == d,
                            onTap: () {
                              Navigator.pop(context);
                              _navegar(d);
                            },
                          ),
                      ],
                    ),
                  ),
                ),
              ],
            ),
          ),
        ),
        body: SafeArea(
          child: IndexedStack(
            index: Destino.values.indexOf(_actual),
            children: [
              for (final d in Destino.values)
                // La cuenta solo se construye mientras está abierta: la contraseña no queda en memoria
                // al salir de ella. Mis reportes no existe sin sesión.
                if (!_visitados.contains(d) ||
                    (d == Destino.cuenta &&
                        (_actual != d || usuario != null)) ||
                    ((d == Destino.misReportes || d == Destino.avisos) &&
                        usuario == null))
                  const SizedBox.shrink()
                else
                  _pagina(d),
            ],
          ),
        ),
        bottomNavigationBar: _actual.enBarra
            ? NavigationBar(
                selectedIndex: _actual.index,
                onDestinationSelected: (i) => _navegar(Destino.barra[i]),
                destinations: [
                  for (final d in Destino.barra)
                    NavigationDestination(icon: Icon(d.icono), label: d.titulo),
                ],
              )
            : null,
      ),
    );
  }
}

/// Número de avisos no leídos del Drawer, en texto (no solo color). Desconocido: no se muestra nada.
class _ContadorAvisos extends StatelessWidget {
  const _ContadorAvisos({required this.controlador});
  final AvisosControlador? controlador;

  @override
  Widget build(BuildContext context) {
    final c = controlador;
    if (c == null) return const SizedBox.shrink();
    return ListenableBuilder(
      listenable: c,
      builder: (context, _) {
        final n = c.noLeidos;
        if (n == null || n == 0) return const SizedBox.shrink();
        return Semantics(
          label: n == 1 ? '1 aviso sin leer' : '$n avisos sin leer',
          child: ExcludeSemantics(
            child: Badge(
              label: Text('$n'),
              largeSize: 22,
              textStyle: const TextStyle(fontWeight: FontWeight.w700),
            ),
          ),
        );
      },
    );
  }
}

/// Contactos públicos aprobados (sin sesión). No se inventan números.
class _Contactos extends StatelessWidget {
  const _Contactos();

  @override
  Widget build(BuildContext context) => SingleChildScrollView(
    padding: const EdgeInsets.all(Espaciado.s2),
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        const SizedBox(height: 12),
        Row(
          children: [
            const CuadroIcono(
              icono: Icons.phone_in_talk_outlined,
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
                      'Contactos de emergencia',
                      style: Theme.of(context).textTheme.titleLarge
                          ?.copyWith(fontWeight: FontWeight.w800),
                    ),
                  ),
                  const Text(
                    'Llama rápidamente al servicio que necesites.',
                    style: TextStyle(color: Colores.textoSecundario),
                  ),
                ],
              ),
            ),
          ],
        ),
        const SizedBox(height: Espaciado.s2),
        ContenidoCargado(
          constructor: (_, contenido) =>
              BloqueContactos(contenido: contenido, conAlerta: true),
        ),
      ],
    ),
  );
}

/// Información pública versionada («Conoce la app» del origen).
class _Informacion extends StatelessWidget {
  const _Informacion();

  @override
  Widget build(BuildContext context) => SingleChildScrollView(
    padding: const EdgeInsets.all(Espaciado.s2),
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        const SizedBox(height: 12),
        Semantics(
          header: true,
          child: Text(
            'Conoce AyniSafe',
            style: Theme.of(context).textTheme.titleLarge
                ?.copyWith(fontWeight: FontWeight.w800),
          ),
        ),
        const SizedBox(height: Espaciado.s2),
        ContenidoCargado(
          constructor: (_, contenido) => ConoceAyniSafe(contenido: contenido),
        ),
      ],
    ),
  );
}
