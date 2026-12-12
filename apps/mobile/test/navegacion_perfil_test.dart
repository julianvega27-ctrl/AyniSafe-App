import 'dart:async';

import 'package:ayni_safe/aplicacion/sesion_controlador.dart';
import 'package:ayni_safe/datos/almacenamiento_sesion.dart';
import 'package:ayni_safe/presentacion/pantallas/acceso_pantalla.dart';
import 'package:ayni_safe/presentacion/pantallas/inicio_pantalla.dart';
import 'package:ayni_safe/presentacion/tema.dart';
import 'package:flutter/material.dart';
import 'package:flutter/rendering.dart';
import 'package:flutter_test/flutter_test.dart';

import 'dobles.dart';

typedef Montaje = ({
  ApiFalsa api,
  ServidorPerfil servidor,
  AlmacenamientoEnMemoria almacen,
  SesionControlador sesion,
  MarcadorFalso marcador,
});

Future<Montaje> montar(
  WidgetTester tester, {
  Map<String, Object?>? contenido,
  Map<String, Object?>? perfil,
  bool conSesion = true,
}) async {
  final api = ApiFalsa();
  final servidor = ServidorPerfil();
  if (perfil != null) servidor.perfil = perfil;
  final cont = contenido ?? contenidoJson();
  api.manejador = (req) async {
    if (req.url.path.endsWith('/publico/contenido')) {
      return respuestaJson(200, cont);
    }
    return servidor.responder(req);
  };
  final almacen = AlmacenamientoEnMemoria(
    conSesion
        ? SesionGuardada(
            token: tokenSesionPrueba,
            expiresAt: ahoraFijo.add(const Duration(hours: 10)),
          )
        : null,
  );
  final sesion = crearSesion(api, almacen);
  await sesion.restaurar();
  final marcador = MarcadorFalso();
  await tester.pumpWidget(appDePrueba(api, sesion, marcador: marcador));
  await tester.pumpAndSettle();
  addTearDown(sesion.dispose);
  return (
    api: api,
    servidor: servidor,
    almacen: almacen,
    sesion: sesion,
    marcador: marcador,
  );
}

Future<void> abrirPerfil(WidgetTester tester) async {
  await tester.tap(find.byTooltip('Abrir perfil'));
  await tester.pumpAndSettle();
}

Future<void> tocar(WidgetTester tester, Finder f) async {
  // Cierra el teclado antes de desplazar y pulsar acciones fuera del formulario visible.
  tester.testTextInput.hide();
  await tester.pumpAndSettle();
  await tester.ensureVisible(f);
  await tester.pumpAndSettle();
  await tester.tap(f);
  await tester.pumpAndSettle();
}

Finder get botonReportar =>
    find.widgetWithText(FilledButton, 'Reportar un incidente');
NavigationBar barra(WidgetTester t) =>
    t.widget<NavigationBar>(find.byType(NavigationBar));
Finder enBarra(String destino) => find.descendant(
  of: find.byType(NavigationBar),
  matching: find.text(destino),
);

/// Abre un destino desde el Drawer.
Future<void> desdeMenu(WidgetTester tester, String titulo) async {
  await tester.tap(find.byTooltip('Open navigation menu'));
  await tester.pumpAndSettle();
  await tocar(tester, find.widgetWithText(ListTile, titulo));
}

void main() {
  group('navegación principal (6.1)', () {
    testWidgets(
      'tras iniciar sesión: Inicio con cuatro destinos y el perfil en la cabecera',
      (tester) async {
        await montar(tester);
        expect(find.byType(InicioPantalla), findsOneWidget);
        for (final destino in ['Inicio', 'Reportar', 'Mapa', 'Contactos']) {
          expect(enBarra(destino), findsOneWidget);
        }
        expect(barra(tester).selectedIndex, 0);
        expect(find.byTooltip('Abrir perfil'), findsOneWidget);
        expect(
          tester.getSize(find.byTooltip('Abrir perfil')).shortestSide,
          greaterThanOrEqualTo(alturaMinimaControl),
        );
        expect(
          tester.getSize(find.byType(NavigationBar)).height,
          greaterThanOrEqualTo(alturaMinimaControl),
        );
      },
    );

    testWidgets(
      'el destino activo se reconoce (índice y estado seleccionado) y cada pestaña conserva su estado',
      (tester) async {
        await montar(tester);
        await tester.tap(enBarra('Mapa'));
        await tester.pumpAndSettle();
        expect(barra(tester).selectedIndex, 2);
        expect(find.text('Mapa de incidencias'), findsOneWidget);
        final inicio = tester.element(
          find.byType(InicioPantalla, skipOffstage: false),
        );
        await tester.tap(
          find.descendant(
            of: find.byType(NavigationBar),
            matching: find.text('Inicio'),
          ),
        );
        await tester.pumpAndSettle();
        // IndexedStack: Inicio no se reconstruyó, conserva su estado.
        expect(
          tester.element(find.byType(InicioPantalla, skipOffstage: false)),
          same(inicio),
        );
      },
    );

    for (final conSesion in [true, false]) {
      testWidgets(
        'accesos rápidos de Inicio ${conSesion ? 'con' : 'sin'} sesión: sin «Aún no disponible» y abren su destino',
        (tester) async {
          await montar(tester, conSesion: conSesion);
          final inicio = find.byType(InicioPantalla);
          expect(
            find.descendant(
              of: inicio,
              matching: find.textContaining('Aún no disponible'),
            ),
            findsNothing,
          );
          expect(
            find.descendant(
              of: inicio,
              matching: find.text('Incidentes publicados'),
            ),
            findsOneWidget,
          );
          expect(
            find.descendant(
              of: inicio,
              matching: find.text('Elige qué alertas recibir'),
            ),
            findsOneWidget,
          );
          await tocar(tester, find.text('Ver el mapa'));
          expect(find.text('Mapa de incidencias'), findsOneWidget);
          await tester.binding.handlePopRoute();
          await tester.pumpAndSettle();
          await tocar(tester, find.text('Ver alertas'));
          expect(
            find.textContaining(
              conSesion
                  ? 'Recibir alertas preventivas'
                  : 'requieren una cuenta',
            ),
            findsOneWidget,
          );
        },
      );
    }

    testWidgets(
      'el retroceso del sistema desde Mapa vuelve a Inicio y no sale de la app',
      (tester) async {
        await montar(tester);
        await tester.tap(
          find.descendant(
            of: find.byType(NavigationBar),
            matching: find.text('Mapa'),
          ),
        );
        await tester.pumpAndSettle();
        final manejado = await tester.binding.handlePopRoute();
        await tester.pumpAndSettle();
        expect(manejado, isTrue);
        expect(barra(tester).selectedIndex, 0);
        expect(find.byType(NavigationBar), findsOneWidget);
      },
    );

    testWidgets(
      'sin sesión verificada no se muestra el shell autenticado: Inicio público',
      (tester) async {
        final m = await montar(tester, conSesion: false);
        expect(find.byTooltip('Abrir perfil'), findsNothing);
        expect(find.byTooltip('Iniciar sesión o crear cuenta'), findsOneWidget);
        expect(find.text('Sin cuenta'), findsOneWidget);
        for (final destino in ['Inicio', 'Reportar', 'Mapa', 'Contactos']) {
          expect(enBarra(destino), findsOneWidget);
        }
        expect(find.text('Mis últimos reportes'), findsNothing);
        // Sin sesión no se consulta perfil ni historial privado.
        expect(
          m.api.solicitudes.where((s) => s.ruta.contains('/perfil')),
          isEmpty,
        );
      },
    );

    testWidgets(
      'navegación pública: el Drawer ofrece destinos públicos e ingreso, sin Mis reportes',
      (tester) async {
        await montar(tester, conSesion: false);
        await tester.tap(find.byTooltip('Open navigation menu'));
        await tester.pumpAndSettle();
        for (final t in [
          'Inicio',
          'Reportar',
          'Mapa',
          'Contactos',
          'Alertas',
          'Conoce AyniSafe',
          'Iniciar sesión o crear cuenta',
        ]) {
          expect(find.widgetWithText(ListTile, t), findsOneWidget, reason: t);
        }
        expect(find.widgetWithText(ListTile, 'Mis reportes'), findsNothing);
        expect(find.widgetWithText(ListTile, 'Perfil'), findsNothing);
        // El retroceso cierra primero el Drawer y conserva el destino.
        await tester.binding.handlePopRoute();
        await tester.pumpAndSettle();
        expect(find.byType(Drawer), findsNothing);
        expect(find.byType(InicioPantalla), findsOneWidget);
      },
    );

    testWidgets(
      'con sesión el Drawer agrega Mis reportes, Avisos y Perfil; Mis reportes y Alertas son operativos',
      (tester) async {
        await montar(tester);
        await desdeMenu(tester, 'Mis reportes');
        expect(
          find.text('Aún no tienes reportes registrados con tu cuenta.'),
          findsOneWidget,
        );
        expect(
          find.byType(NavigationBar),
          findsNothing,
        ); // destino del Drawer, como el origen
        // P8: Alertas es operativa; abrirla no pide permisos de ubicación ni de notificaciones.
        await desdeMenu(tester, 'Alertas');
        expect(find.text('Recibir alertas preventivas'), findsOneWidget);
        expect(find.text('Aún no disponible'), findsNothing);
        await tester.binding.handlePopRoute();
        await tester.pumpAndSettle();
        expect(find.byType(InicioPantalla), findsOneWidget);
        await tester.tap(find.byTooltip('Open navigation menu'));
        await tester.pumpAndSettle();
        expect(find.widgetWithText(ListTile, 'Perfil'), findsOneWidget);
      },
    );

    testWidgets(
      'acceso desde la navegación pública: cuenta y registro vigentes, sin sesión ficticia',
      (tester) async {
        final m = await montar(tester, conSesion: false);
        await tocar(tester, find.byTooltip('Iniciar sesión o crear cuenta'));
        expect(find.byType(AccesoPantalla), findsOneWidget);
        expect(find.widgetWithText(TextButton, 'Crear cuenta'), findsOneWidget);
        expect(m.sesion.estado, isA<SesionAnonima>());
        // Salir de la cuenta descarta el formulario (la contraseña no queda en memoria).
        await tester.binding.handlePopRoute();
        await tester.pumpAndSettle();
        expect(find.byType(AccesoPantalla), findsNothing);
        expect(find.byType(InicioPantalla), findsOneWidget);
      },
    );

    testWidgets(
      'sesión que vence o se revoca: sale del shell y no deja historial',
      (tester) async {
        final m = await montar(tester);
        await abrirPerfil(tester);
        await m.sesion.alSesionInvalida();
        await tester.pumpAndSettle();
        // Aviso de sesión vencida en el acceso de la navegación pública (como el origen).
        expect(find.byType(AccesoPantalla), findsOneWidget);
        expect(find.byTooltip('Abrir perfil'), findsNothing);
        expect(find.text('Hola, Rosa Quispe'), findsNothing);
        await tester.binding.handlePopRoute();
        await tester.pumpAndSettle();
        expect(find.text('Hola, Rosa Quispe'), findsNothing);
      },
    );
  });

  group('Inicio y destinos pendientes (6.2)', () {
    testWidgets(
      '«Reportar un incidente» abre el formulario operativo sin pedir permisos ni enviar nada',
      (tester) async {
        final m = await montar(tester);
        expect(find.text('Hola, Rosa Quispe'), findsOneWidget);
        expect(find.text('Disponible próximamente'), findsNothing);
        await tocar(tester, botonReportar);
        expect(barra(tester).selectedIndex, 1);
        expect(find.text('Nuevo reporte'), findsOneWidget);
        expect(
          find.widgetWithText(TextField, 'Describe lo sucedido'),
          findsOneWidget,
        );
        // Con cuenta no se pide teléfono; nada se envía al abrir.
        expect(
          find.widgetWithText(TextField, 'Teléfono de contacto'),
          findsNothing,
        );
        expect(m.api.contar('POST', '/incidentes'), 0);
      },
    );

    testWidgets(
      'Inicio con cuenta muestra la sección de reportes propios en su estado vacío, sin datos de ejemplo',
      (tester) async {
        await montar(tester);
        expect(find.text('Mis últimos reportes'), findsOneWidget);
        expect(find.textContaining('Aún no tienes reportes'), findsOneWidget);
        expect(find.textContaining(RegExp(r'\d{3,}')), findsNothing);
        await tocar(tester, enBarra('Contactos'));
        expect(find.textContaining('aún no están disponibles'), findsOneWidget);
        expect(find.textContaining('no despacha emergencias'), findsOneWidget);
        expect(find.textContaining(RegExp(r'\d{3,}')), findsNothing);
      },
    );

    testWidgets(
      'Alertas (P8) carga preferencias sin pedir ubicación; Mapa es operativo (P7)',
      (tester) async {
        final m = await montar(tester);
        await tester.tap(enBarra('Mapa'));
        await tester.pumpAndSettle();
        expect(find.text('Aún no disponible'), findsNothing);
        expect(find.text('Mapa de incidencias'), findsOneWidget);
        await desdeMenu(tester, 'Alertas');
        expect(find.text('Aún no disponible'), findsNothing);
        expect(find.text('Avisos de mis reportes'), findsOneWidget);
        expect(m.api.contar('GET', '/ciudadano/alertas/preferencias'), 1);
        expect(
          m.api.contar('PUT', '/ciudadano/alertas/ubicacion'),
          0,
          reason: 'la ubicación solo se comparte al pulsar el botón',
        );
      },
    );

    testWidgets(
      'con reportes propios: Inicio lista tres del servidor y lleva a Mis reportes',
      (tester) async {
        final api = ApiFalsa();
        final servidor = ServidorPerfil()
          ..incidentes = [
            for (var i = 1; i <= 4; i++)
              {
                'referencia': 'INC-AAAAA-AAAA$i',
                'categoria': {'id': 'robo', 'nombre': 'Robo'},
                'estado': 'REGISTRADO',
                'recibidoEn': '2026-11-2${i}T15:00:00.000Z',
                'territorio': {
                  'estado': 'pendiente',
                  'motivo': 'sin_cartografia',
                },
              },
          ];
        api.manejador = (req) async {
          if (req.url.path.endsWith('/publico/contenido')) {
            return respuestaJson(200, contenidoJson());
          }
          return servidor.responder(req);
        };
        final almacen = AlmacenamientoEnMemoria(
          SesionGuardada(
            token: tokenSesionPrueba,
            expiresAt: ahoraFijo.add(const Duration(hours: 10)),
          ),
        );
        final sesion = crearSesion(api, almacen);
        await sesion.restaurar();
        addTearDown(sesion.dispose);
        await tester.pumpWidget(appDePrueba(api, sesion));
        await tester.pumpAndSettle();
        for (var i = 1; i <= 3; i++) {
          expect(find.text('INC-AAAAA-AAAA$i'), findsOneWidget);
        }
        expect(find.text('INC-AAAAA-AAAA4'), findsNothing);
        final consulta = api.solicitudes
            .where((s) => s.ruta.endsWith('/ciudadano/incidentes'))
            .first;
        expect(
          consulta.cabeceras['Authorization'],
          'Bearer $tokenSesionPrueba',
        );
        await tocar(tester, find.text('Ver todos mis reportes'));
        expect(
          find.text(
            'Consulta y da seguimiento a los incidentes que registraste con tu cuenta.',
          ),
          findsOneWidget,
        );
      },
    );

    testWidgets(
      'sin cuenta: Inicio y el Drawer ofrecen «Consultar con código» y Reportar es operativo como invitado',
      (tester) async {
        final m = await montar(tester, conSesion: false);
        await tocar(tester, find.text('Consultar con código'));
        expect(
          find.widgetWithText(TextField, 'Código de seguimiento'),
          findsOneWidget,
        );
        await tester.tap(find.byTooltip('Open navigation menu'));
        await tester.pumpAndSettle();
        expect(
          find.widgetWithText(ListTile, 'Consultar con código'),
          findsOneWidget,
        );
        expect(find.widgetWithText(ListTile, 'Mis reportes'), findsNothing);
        await tocar(tester, find.widgetWithText(ListTile, 'Reportar'));
        expect(find.text('Paso 1 de 2'), findsOneWidget);
        expect(find.byKey(const Key('burbujaReporteIa')), findsNothing);
        expect(
          find.widgetWithText(TextField, 'Describe lo sucedido'),
          findsOneWidget,
        );
        expect(m.sesion.estado, isA<SesionAnonima>());
      },
    );

    testWidgets(
      'con contactos aprobados: se muestran y «Llamar al <número>» abre el marcador sin llamar ni pedir permisos',
      (tester) async {
        final m = await montar(
          tester,
          contenido: contenidoJson(
            contactosAprobados: true,
            contactos: [
              {
                'institucion': 'Institución de prueba',
                'numero': '123',
                'cobertura': 'Zona de prueba',
                'fuente': 'Fuente de prueba',
                'verificadoAt': '2026-11-01',
              },
            ],
          ),
        );
        await tocar(tester, enBarra('Contactos'));
        expect(find.text('Institución de prueba'), findsOneWidget);
        expect(find.textContaining('aún no están disponibles'), findsNothing);
        expect(find.text('¿Estás en una emergencia?'), findsOneWidget);
        expect(
          find.text('Llama rápidamente al servicio que necesites.'),
          findsOneWidget,
        );
        expect(find.text('Llamar'), findsOneWidget);
        await tocar(tester, find.byKey(const Key('llamar-123')));
        expect(m.marcador.abiertos, ['123']);
        expect(m.api.solicitudes.where((s) => s.metodo == 'POST'), isEmpty);
      },
    );

    testWidgets(
      'consolidación 11: agrupa por cobertura (todo el piloto primero) y muestra el nombre visible',
      (tester) async {
        final m = await montar(
          tester,
          contenido: contenidoJson(
            contactosAprobados: true,
            contactos: [
              {
                'institucion': 'PNP',
                'nombre': 'Central PNP',
                'numero': '105',
                'cobertura': 'Todo el piloto',
                'distritoId': null,
                'fuente': 'Directorio de prueba',
                'verificadoAt': '2026-11-28',
              },
              {
                'institucion': 'Serenazgo',
                'nombre': 'Serenazgo de Carmen Alto',
                'numero': '066312345',
                'cobertura': 'Carmen Alto',
                'distritoId': 'DIS-03',
                'fuente': 'Municipalidad de prueba',
                'verificadoAt': '2026-11-27',
              },
            ],
          ),
        );
        await tocar(tester, enBarra('Contactos'));
        final general = tester.getTopLeft(find.text('Todo el piloto')).dy;
        final central = tester.getTopLeft(find.text('Central PNP')).dy;
        final distrito = tester.getTopLeft(find.text('Carmen Alto')).dy;
        final serenazgo = tester
            .getTopLeft(find.text('Serenazgo de Carmen Alto'))
            .dy;
        expect(
          general < central && central < distrito && distrito < serenazgo,
          isTrue,
        );
        expect(find.text('PNP'), findsOneWidget);
        // La fuente y la fecha de verificación se registran en el panel, pero la app no las muestra.
        expect(find.textContaining('Directorio de prueba'), findsNothing);
        expect(find.textContaining('2026-11-28'), findsNothing);
        await tester.ensureVisible(find.byKey(const Key('llamar-066312345')));
        await tocar(tester, find.byKey(const Key('llamar-066312345')));
        expect(m.marcador.abiertos, ['066312345']);
      },
    );

    testWidgets(
      'el contenido de prueba no forma parte de la fuente real (ver pruebas de la API)',
      (tester) async {
        // Sin contactos aprobados no existe ninguna acción de llamada.
        await montar(tester);
        expect(find.text('Llamar'), findsNothing);
      },
    );
  });

  group('perfil (6.3)', () {
    testWidgets(
      'muestra datos, correo de solo lectura, acceso a Alertas y accesos informativos',
      (tester) async {
        await montar(
          tester,
          perfil: perfilJson(telefono: '987654321', compartir: true),
        );
        await abrirPerfil(tester);
        expect(find.text('Mi cuenta'), findsOneWidget);
        expect(
          find.text('Gestiona tus datos, preferencias y privacidad.'),
          findsOneWidget,
        );
        expect(find.text('Rosa Quispe'), findsOneWidget);
        // Tarjeta de usuario (avatar de iniciales, sin imagen) y fila «Correo» de Mis datos.
        expect(find.text('RQ'), findsOneWidget);
        expect(find.text('Cuenta registrada'), findsOneWidget);
        expect(find.text('rosa@ejemplo.com'), findsNWidgets(2));
        expect(find.text('Mis datos'), findsOneWidget);
        expect(
          find.byType(Image),
          findsNothing,
          reason: 'el avatar no usa imagen',
        );
        expect(find.textContaining('Solo lectura'), findsNothing);
        expect(find.textContaining('verificado'), findsNothing);
        expect(find.text('987654321'), findsOneWidget);
        expect(find.text('Autorizado'), findsOneWidget);
        expect(
          find.textContaining(
            'solo lo verá el responsable de la institución principal',
          ),
          findsNothing,
        );
        expect(
          find.textContaining('no se comparte con ninguna institución'),
          findsNothing,
        );
        expect(
          find.byType(TextField),
          findsNothing,
          reason: 'el correo no tiene control de edición',
        );
        // Consolidación: Preferencias ofrece el acceso a Alertas, sin declararlas no disponibles.
        expect(find.textContaining('Aún no disponible'), findsNothing);
        expect(find.widgetWithText(ListTile, 'Alertas'), findsOneWidget);
        for (final enlace in [
          'Privacidad',
          'Acerca de AyniSafe',
          'Desarrolladores',
        ]) {
          expect(find.widgetWithText(ListTile, enlace), findsOneWidget);
        }
        // Cada opción lleva su descripción breve bajo el título.
        expect(
          find.text(
            'Gestiona de qué zonas y categorías quieres recibir avisos.',
          ),
          findsOneWidget,
        );
        expect(find.text('Cómo cuidamos tu información.'), findsOneWidget);
        expect(find.text('Finalidad y cómo funciona la app.'), findsOneWidget);
        expect(
          find.text('Conoce al equipo detrás de AyniSafe.'),
          findsOneWidget,
        );
        expect(find.text('Números y servicios de ayuda.'), findsOneWidget);
        expect(find.text('Cerrar sesión'), findsOneWidget);
      },
    );

    testWidgets(
      'Preferencias → Alertas: cierra el perfil y abre Alertas sin pedir permisos',
      (tester) async {
        final m = await montar(tester);
        await abrirPerfil(tester);
        await tocar(tester, find.widgetWithText(ListTile, 'Alertas'));
        expect(
          find.text('Mi cuenta'),
          findsNothing,
          reason: 'el perfil se cierra',
        );
        expect(find.text('Recibir alertas preventivas'), findsOneWidget);
        expect(m.api.contar('GET', '/ciudadano/alertas/preferencias'), 1);
        expect(
          m.api.contar('PUT', '/ciudadano/alertas/ubicacion'),
          0,
          reason: 'la ubicación solo se comparte al pulsar el botón',
        );
        // Alertas es un destino del shell: el retroceso vuelve a Inicio, no al perfil.
        await tester.binding.handlePopRoute();
        await tester.pumpAndSettle();
        expect(find.byType(InicioPantalla), findsOneWidget);
        expect(find.text('Mi perfil'), findsNothing);
      },
    );

    testWidgets(
      'sin teléfono: «No registrado» y autorización «No autorizado»',
      (tester) async {
        await montar(tester);
        await abrirPerfil(tester);
        expect(find.text('No registrado'), findsOneWidget);
        expect(find.text('No autorizado'), findsOneWidget);
      },
    );

    testWidgets(
      'error al cargar: mensaje con «Reintentar» y sin datos supuestos',
      (tester) async {
        final m = await montar(tester);
        final previo = m.api.manejador;
        m.api.manejador = (req) async {
          if (req.url.path.endsWith('/perfil')) throw Exception('sin red');
          return previo(req);
        };
        await abrirPerfil(tester);
        expect(find.textContaining('No hay conexión'), findsOneWidget);
        expect(find.text('Mi cuenta'), findsOneWidget);
        expect(find.text('rosa@ejemplo.com'), findsNothing);
        m.api.manejador = previo;
        await tocar(tester, find.widgetWithText(TextButton, 'Reintentar'));
        expect(find.text('rosa@ejemplo.com'), findsNWidgets(2));
      },
    );

    testWidgets(
      'editar nombre: persiste, el perfil lo confirma y el saludo de Inicio cambia',
      (tester) async {
        final m = await montar(tester);
        await abrirPerfil(tester);
        await tocar(
          tester,
          find.widgetWithText(OutlinedButton, 'Editar datos'),
        );
        await escribirEn(tester, 'Nombre', '  Rosa Nueva ');
        await tocar(
          tester,
          find.widgetWithText(FilledButton, 'Guardar cambios'),
        );
        expect(find.text('Guardamos tus cambios.'), findsOneWidget);
        expect(find.text('Rosa Nueva'), findsOneWidget);
        expect(m.servidor.perfil['nombre'], 'Rosa Nueva');
        await tester.pageBack();
        await tester.pumpAndSettle();
        expect(find.text('Hola, Rosa Nueva'), findsOneWidget);
      },
    );

    testWidgets(
      'el formulario no ofrece editar el correo, DNI ni rol y el teléfono es opcional',
      (tester) async {
        await montar(tester);
        await abrirPerfil(tester);
        await tocar(
          tester,
          find.widgetWithText(OutlinedButton, 'Editar datos'),
        );
        expect(find.widgetWithText(TextField, 'Nombre'), findsOneWidget);
        expect(
          find.widgetWithText(TextField, 'Teléfono (opcional)'),
          findsOneWidget,
        );
        expect(find.widgetWithText(TextField, 'Correo'), findsNothing);
        // El correo es un aviso informativo corto, sin control de edición ni valor repetido.
        expect(
          find.text('Tu correo no se puede cambiar desde aquí.'),
          findsOneWidget,
        );
        expect(find.text('rosa@ejemplo.com'), findsNothing);
        expect(find.textContaining('Solo lectura'), findsNothing);
        // Teléfono compartido en su tarjeta, con el texto de negocio vigente.
        expect(find.text('Compartir mi teléfono'), findsOneWidget);
        expect(find.text('Autorizo compartir mi teléfono'), findsOneWidget);
        expect(
          find.textContaining(
            'solo lo verá el responsable de la institución principal',
          ),
          findsOneWidget,
        );
        expect(
          find.textContaining(RegExp('DNI|Rol', caseSensitive: false)),
          findsNothing,
        );
      },
    );

    testWidgets(
      'teléfono vacío es válido; sin teléfono la autorización está deshabilitada',
      (tester) async {
        final m = await montar(tester);
        await abrirPerfil(tester);
        await tocar(
          tester,
          find.widgetWithText(OutlinedButton, 'Editar datos'),
        );
        expect(
          tester.widget<SwitchListTile>(find.byType(SwitchListTile)).onChanged,
          isNull,
        );
        await tocar(
          tester,
          find.widgetWithText(FilledButton, 'Guardar cambios'),
        );
        expect(find.text('Guardamos tus cambios.'), findsOneWidget);
        expect(m.servidor.perfil['telefono'], isNull);
      },
    );

    testWidgets(
      'otorgar y revocar la autorización: el teléfono se conserva al revocar',
      (tester) async {
        final m = await montar(tester);
        await abrirPerfil(tester);
        await tocar(
          tester,
          find.widgetWithText(OutlinedButton, 'Editar datos'),
        );
        await escribirEn(tester, 'Teléfono (opcional)', '+51 987-654-321');
        await tester.pumpAndSettle();
        await tocar(tester, find.byType(SwitchListTile));
        await tocar(
          tester,
          find.widgetWithText(FilledButton, 'Guardar cambios'),
        );
        expect(m.servidor.perfil, containsPair('compartirTelefono', true));
        expect(m.servidor.perfil['telefono'], '+51987654321');
        expect(find.text('Autorizado'), findsOneWidget);

        await tocar(
          tester,
          find.widgetWithText(OutlinedButton, 'Editar datos'),
        );
        expect(
          tester.widget<SwitchListTile>(find.byType(SwitchListTile)).value,
          isTrue,
        );
        await tocar(tester, find.byType(SwitchListTile));
        await tocar(
          tester,
          find.widgetWithText(FilledButton, 'Guardar cambios'),
        );
        expect(m.servidor.perfil, containsPair('compartirTelefono', false));
        expect(m.servidor.perfil['telefono'], '+51987654321');
        expect(find.text('No autorizado'), findsOneWidget);
      },
    );

    testWidgets(
      'cambiar o borrar el número apaga la autorización y hay que volver a decidir',
      (tester) async {
        await montar(
          tester,
          perfil: perfilJson(telefono: '987654321', compartir: true),
        );
        await abrirPerfil(tester);
        await tocar(
          tester,
          find.widgetWithText(OutlinedButton, 'Editar datos'),
        );
        expect(
          tester.widget<SwitchListTile>(find.byType(SwitchListTile)).value,
          isTrue,
        );
        await escribirEn(tester, 'Teléfono (opcional)', '912345678');
        await tester.pumpAndSettle();
        expect(
          tester.widget<SwitchListTile>(find.byType(SwitchListTile)).value,
          isFalse,
        );
        await escribirEn(tester, 'Teléfono (opcional)', '');
        await tester.pumpAndSettle();
        final interruptor = tester.widget<SwitchListTile>(
          find.byType(SwitchListTile),
        );
        expect(interruptor.value, isFalse);
        expect(interruptor.onChanged, isNull);
      },
    );

    testWidgets(
      'el aviso del consentimiento explica que solo lo ve el responsable de la principal',
      (tester) async {
        await montar(tester);
        await abrirPerfil(tester);
        await tocar(
          tester,
          find.widgetWithText(OutlinedButton, 'Editar datos'),
        );
        expect(
          find.textContaining('no se comparte con ninguna institución'),
          findsNothing,
        );
        expect(
          find.textContaining(
            'solo lo verá el responsable de la institución principal de tus reportes',
          ),
          findsOneWidget,
        );
        expect(
          find.textContaining('no se publica ni va en los avisos'),
          findsOneWidget,
        );
        expect(
          find.textContaining('Puedes revocarlo cuando quieras'),
          findsOneWidget,
        );
      },
    );

    testWidgets(
      'errores: teléfono inválido junto al campo, y fallo del servidor sin afirmar que se guardó',
      (tester) async {
        final m = await montar(tester);
        await abrirPerfil(tester);
        await tocar(
          tester,
          find.widgetWithText(OutlinedButton, 'Editar datos'),
        );
        await escribirEn(tester, 'Teléfono (opcional)', 'abc');
        await tocar(
          tester,
          find.widgetWithText(FilledButton, 'Guardar cambios'),
        );
        expect(
          find.textContaining('Ingresa un teléfono de 7 a 15 dígitos'),
          findsOneWidget,
        );
        expect(find.byIcon(Icons.error_outline), findsWidgets);
        expect(m.api.contar('PATCH', '/perfil'), 0);

        await escribirEn(tester, 'Teléfono (opcional)', '987654321');
        await escribirEn(tester, 'Nombre', 'Nombre editado');
        final previo = m.api.manejador;
        m.api.manejador = (req) async {
          if (req.method == 'PATCH') throw Exception('sin red');
          return previo(req);
        };
        await tocar(
          tester,
          find.widgetWithText(FilledButton, 'Guardar cambios'),
        );
        expect(find.textContaining('No hay conexión'), findsOneWidget);
        expect(find.textContaining('No se guardó'), findsOneWidget);
        expect(find.text('Guardamos tus cambios.'), findsNothing);
        expect(textoDe(tester, 'Nombre'), 'Nombre editado');
        expect(textoDe(tester, 'Teléfono (opcional)'), '987654321');
        expect(
          find.text('Editar datos'),
          findsWidgets,
          reason: 'sigue en el formulario',
        );
      },
    );

    testWidgets(
      'un solo envío: varios toques durante la solicitud emiten una sola',
      (tester) async {
        final m = await montar(tester);
        await abrirPerfil(tester);
        await tocar(
          tester,
          find.widgetWithText(OutlinedButton, 'Editar datos'),
        );
        m.servidor.retenerPatch = Completer<void>();
        await escribirEn(tester, 'Nombre', 'Otro nombre');
        final guardar = find.widgetWithText(FilledButton, 'Guardar cambios');
        await tester.ensureVisible(guardar);
        await tester.tap(guardar);
        await tester.pump();
        expect(find.text('Guardando…'), findsOneWidget);
        await tester.tap(
          find.widgetWithText(FilledButton, 'Guardando…'),
          warnIfMissed: false,
        );
        await tester.pump();
        expect(m.api.contar('PATCH', '/perfil'), 1);
        m.servidor.retenerPatch!.complete();
        await tester.pumpAndSettle();
        expect(m.api.contar('PATCH', '/perfil'), 1);
      },
    );

    testWidgets('401 al guardar: vuelve al acceso sin mostrar datos privados', (
      tester,
    ) async {
      final m = await montar(tester);
      await abrirPerfil(tester);
      await tocar(tester, find.widgetWithText(OutlinedButton, 'Editar datos'));
      m.api.siempre(() => respuestaJson(401, errorJson('UNAUTHENTICATED')));
      await tocar(tester, find.widgetWithText(FilledButton, 'Guardar cambios'));
      expect(find.byType(AccesoPantalla), findsOneWidget);
      expect(find.text('rosa@ejemplo.com'), findsNothing);
      expect(m.almacen.guardada, isNull);
    });

    testWidgets(
      'perfil propio frente a otro usuario: nunca se pide un perfil por identificador',
      (tester) async {
        final m = await montar(tester);
        await abrirPerfil(tester);
        await tocar(
          tester,
          find.widgetWithText(OutlinedButton, 'Editar datos'),
        );
        await tocar(
          tester,
          find.widgetWithText(FilledButton, 'Guardar cambios'),
        );
        for (final s in m.api.solicitudes.where(
          (s) => s.ruta.contains('/perfil'),
        )) {
          expect(s.ruta, endsWith('/api/v1/perfil'));
          expect(s.consulta, isEmpty);
        }
        final patch = m.api.solicitudes.firstWhere((s) => s.metodo == 'PATCH');
        expect(patch.json!.keys, isNot(contains('id')));
        expect(patch.json!.keys, isNot(contains('correo')));
      },
    );
  });

  group('contenido público desde el perfil y salida (6.4, 6.6)', () {
    testWidgets(
      'Privacidad, Acerca de y Desarrolladores muestran el contenido publicado',
      (tester) async {
        await montar(tester);
        await abrirPerfil(tester);
        await tocar(tester, find.widgetWithText(ListTile, 'Privacidad'));
        expect(find.text('Texto de privacidad de prueba.'), findsOneWidget);
        await tester.pageBack();
        await tester.pumpAndSettle();
        await tocar(
          tester,
          find.widgetWithText(ListTile, 'Acerca de AyniSafe'),
        );
        expect(find.text('Finalidad de prueba de AyniSafe.'), findsOneWidget);
        expect(
          find.text('Funcionamiento de prueba de AyniSafe.'),
          findsOneWidget,
        );
        await tester.pageBack();
        await tester.pumpAndSettle();
        await tocar(tester, find.widgetWithText(ListTile, 'Desarrolladores'));
        expect(find.text('Dev de Prueba'), findsOneWidget);
      },
    );

    testWidgets(
      'Conoce AyniSafe: banner con la marca y enlaces a Privacidad y Desarrolladores',
      (tester) async {
        await montar(tester, conSesion: false);
        await desdeMenu(tester, 'Conoce AyniSafe');
        expect(find.text('AyniSafe'), findsWidgets);
        expect(find.text('Finalidad de prueba de AyniSafe.'), findsOneWidget);
        await tocar(tester, find.widgetWithText(ListTile, 'Privacidad'));
        expect(find.text('Texto de privacidad de prueba.'), findsOneWidget);
      },
    );

    testWidgets(
      'secciones sin aprobar: se declara que no están disponibles, sin texto supuesto',
      (tester) async {
        final contenido = contenidoJson();
        contenido['desarrolladores'] = {'estado': 'pendiente'};
        contenido['app'] = {'estado': 'pendiente'};
        await montar(tester, contenido: contenido);
        await abrirPerfil(tester);
        await tocar(tester, find.widgetWithText(ListTile, 'Desarrolladores'));
        expect(find.textContaining('aún no está disponible'), findsOneWidget);
        expect(find.text('Dev de Prueba'), findsNothing);
        await tester.pageBack();
        await tester.pumpAndSettle();
        await tocar(
          tester,
          find.widgetWithText(ListTile, 'Acerca de AyniSafe'),
        );
        expect(find.textContaining('aún no está disponible'), findsOneWidget);
      },
    );

    testWidgets(
      'cerrar sesión desde el perfil: acceso sin historial y sin datos del perfil en pantalla',
      (tester) async {
        final m = await montar(
          tester,
          perfil: perfilJson(telefono: '987654321'),
        );
        await abrirPerfil(tester);
        expect(find.text('987654321'), findsOneWidget);
        await tocar(tester, find.text('Cerrar sesión'));
        // Vuelve a Inicio público con el aviso de cierre y sin pila privada.
        expect(find.byTooltip('Iniciar sesión o crear cuenta'), findsOneWidget);
        expect(find.text('Cerraste sesión.'), findsOneWidget);
        await tester.binding.handlePopRoute();
        await tester.pumpAndSettle();
        expect(find.text('987654321'), findsNothing);
        expect(find.text('rosa@ejemplo.com'), findsNothing);
        expect(find.text('Hola, Rosa Quispe'), findsNothing);
        expect(m.almacen.guardada, isNull);
        final navegador = tester.state<NavigatorState>(find.byType(Navigator));
        expect(navegador.canPop(), isFalse);
      },
    );

    testWidgets(
      'otra persona que inicia sesión después no ve el perfil anterior',
      (tester) async {
        final m = await montar(
          tester,
          perfil: perfilJson(nombre: 'Persona A', telefono: '987654321'),
        );
        await abrirPerfil(tester);
        await tocar(tester, find.text('Cerrar sesión'));
        m.servidor.perfil = perfilJson(nombre: 'Persona B');
        m.almacen.guardada = SesionGuardada(
          token: tokenSesionPrueba,
          expiresAt: ahoraFijo.add(const Duration(hours: 5)),
        );
        await m.sesion.restaurar();
        await tester.pumpAndSettle();
        await abrirPerfil(tester);
        expect(find.text('Persona B'), findsOneWidget);
        expect(find.text('Persona A'), findsNothing);
        expect(find.text('987654321'), findsNothing);
      },
    );
  });

  group('accesibilidad (6.6)', () {
    testWidgets(
      'texto al 200 %: el lema y los títulos de Inicio no se recortan',
      (tester) async {
        tester.view.physicalSize = const Size(360 * 3, 640 * 3);
        tester.view.devicePixelRatio = 3;
        tester.platformDispatcher.textScaleFactorTestValue = 2.0;
        addTearDown(() {
          tester.view.resetPhysicalSize();
          tester.view.resetDevicePixelRatio();
          tester.platformDispatcher.clearTextScaleFactorTestValue();
        });
        await montar(tester, conSesion: false);
        for (final texto in [
          'Cuidarnos es tarea de todos',
          '¿Necesitas reportar?',
          'Consultar con código',
        ]) {
          final parrafo = tester.renderObject<RenderParagraph>(
            find.text(texto),
          );
          expect(parrafo.didExceedMaxLines, isFalse, reason: texto);
          // Cabe en su ancho disponible: el recorte del Chip original dejaba texto fuera.
          expect(parrafo.size.width, lessThanOrEqualTo(360), reason: texto);
          expect(
            tester.getRect(find.text(texto)).right,
            lessThanOrEqualTo(360),
            reason: texto,
          );
        }
        expect(tester.takeException(), isNull);
      },
    );

    testWidgets(
      'texto al 200 % en un teléfono estrecho: Inicio, destinos, perfil y edición sin desbordes',
      (tester) async {
        tester.view.physicalSize = const Size(360 * 3, 640 * 3);
        tester.view.devicePixelRatio = 3;
        tester.platformDispatcher.textScaleFactorTestValue = 2.0;
        addTearDown(() {
          tester.view.resetPhysicalSize();
          tester.view.resetDevicePixelRatio();
          tester.platformDispatcher.clearTextScaleFactorTestValue();
        });
        await montar(
          tester,
          perfil: perfilJson(telefono: '987654321', compartir: true),
        );
        expect(tester.takeException(), isNull);
        for (final destino in ['Reportar', 'Mapa', 'Contactos']) {
          await tester.tap(enBarra(destino));
          await tester.pumpAndSettle();
          expect(tester.takeException(), isNull, reason: destino);
        }
        for (final destino in ['Alertas', 'Conoce AyniSafe', 'Mis reportes']) {
          await desdeMenu(tester, destino);
          expect(tester.takeException(), isNull, reason: destino);
        }
        await abrirPerfil(tester);
        expect(tester.takeException(), isNull);
        final editar = find.widgetWithText(OutlinedButton, 'Editar datos');
        await tester.ensureVisible(editar);
        expect(
          tester.getSize(editar).height,
          greaterThanOrEqualTo(alturaMinimaControl),
        );
        await tocar(tester, editar);
        expect(tester.takeException(), isNull);
        final guardar = find.widgetWithText(FilledButton, 'Guardar cambios');
        await tester.ensureVisible(guardar);
        await tester.pumpAndSettle();
        expect(
          tester.getSize(guardar).height,
          greaterThanOrEqualTo(alturaMinimaControl),
        );
        expect(tester.takeException(), isNull);
      },
    );

    testWidgets(
      'semántica: perfil, destinos, últimos reportes y estado pendiente tienen etiquetas anunciables',
      (tester) async {
        final semantica = tester.ensureSemantics();
        await montar(tester);
        final nodo = tester
            .getSemantics(
              find.descendant(
                of: find.byTooltip('Abrir perfil'),
                matching: find.byWidgetPredicate((w) => w is OutlinedButton),
              ),
            )
            .getSemanticsData();
        expect('${nodo.label} ${nodo.tooltip}', contains('perfil'));
        expect(nodo.flagsCollection.isButton, isTrue);
        expect(
          find.bySemanticsLabel(RegExp('Reportar un incidente')),
          findsWidgets,
        );
        expect(
          find.bySemanticsLabel(RegExp('Mis últimos reportes')),
          findsWidgets,
        );
        await desdeMenu(tester, 'Alertas');
        expect(
          find.bySemanticsLabel(RegExp('Recibir alertas preventivas')),
          findsWidgets,
        );
        semantica.dispose();
      },
    );
  });
}
