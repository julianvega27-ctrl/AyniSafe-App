/**
 * Datos de demostración (design.md D13), aprobados por el responsable el 13/12/2026.
 * Todas las personas son inventadas. Las sedes usan los nombres del catálogo del documento 10 y se
 * marcan es_demostracion = true (regla del documento 10 §4): nunca se presentan como participación
 * institucional confirmada. Los correos usan el dominio del proyecto para que ningún envío llegue a
 * terceros.
 */

export type Institucion = 'pnp' | 'bomberos' | 'samu' | 'serenazgo';
export type Distrito = 'DIS-01' | 'DIS-02' | 'DIS-03' | 'DIS-04' | 'DIS-05';

export interface PersonaSembrada {
  readonly nombre: string;
  /** Parte local del correo; el dominio se agrega al sembrar. */
  readonly usuario: string;
}

export interface SedeSembrada {
  readonly clave: string;
  readonly institucion: Institucion;
  readonly nombre: string;
  readonly ubicacion: Distrito;
  readonly cobertura: readonly Distrito[];
  readonly operadores: readonly PersonaSembrada[];
}

/** Competencias por institución, alineadas con la matriz de enrutamiento vigente (matriz-09-v1). */
export const COMPETENCIAS: Readonly<Record<Institucion, readonly string[]>> = {
  pnp: ['robo', 'asalto', 'agresion', 'pelea', 'violencia', 'acoso', 'actividad-sospechosa', 'vandalismo', 'otro-incidente-seguridad', 'accidente-transito'],
  bomberos: ['incendio', 'inundacion', 'deslizamiento', 'danos-sismo', 'accidente-transito'],
  samu: ['emergencia-medica', 'accidente-transito', 'agresion', 'pelea', 'violencia'],
  serenazgo: ['otra-emergencia', 'actividad-sospechosa', 'vandalismo'],
};

const TODOS: readonly Distrito[] = ['DIS-01', 'DIS-02', 'DIS-03', 'DIS-04', 'DIS-05'];

export const SEDES: readonly SedeSembrada[] = [
  { clave: 'pnp-ayacucho', institucion: 'pnp', nombre: 'Comisaría PNP Ayacucho «A»', ubicacion: 'DIS-01', cobertura: ['DIS-01', 'DIS-04'],
    operadores: [{ nombre: 'Carlos Quispe Huamán', usuario: 'carlos.quispe' }, { nombre: 'Rosa Palomino Cárdenas', usuario: 'rosa.palomino' }] },
  { clave: 'pnp-sjb', institucion: 'pnp', nombre: 'Comisaría PNP San Juan Bautista «A»', ubicacion: 'DIS-02', cobertura: ['DIS-02'],
    operadores: [{ nombre: 'Javier Huamaní Tineo', usuario: 'javier.huamani' }] },
  { clave: 'pnp-carmen-alto', institucion: 'pnp', nombre: 'Comisaría PNP Carmen Alto «B»', ubicacion: 'DIS-03', cobertura: ['DIS-03'],
    operadores: [{ nombre: 'Lucía Pariona Vilca', usuario: 'lucia.pariona' }] },
  { clave: 'pnp-aac', institucion: 'pnp', nombre: 'Comisaría PNP Andrés Avelino Cáceres', ubicacion: 'DIS-05', cobertura: ['DIS-05'],
    operadores: [{ nombre: 'Miguel Ayala Ccorahua', usuario: 'miguel.ayala' }] },
  { clave: 'bomberos-63', institucion: 'bomberos', nombre: 'Compañía de Bomberos Ayacucho n.º 63', ubicacion: 'DIS-01', cobertura: ['DIS-01', 'DIS-03', 'DIS-04'],
    operadores: [{ nombre: 'Daniel Gutiérrez Medina', usuario: 'daniel.gutierrez' }] },
  { clave: 'bomberos-salvador', institucion: 'bomberos', nombre: 'Compañía de Bomberos Salvador San Juan', ubicacion: 'DIS-02', cobertura: ['DIS-02', 'DIS-05'],
    operadores: [{ nombre: 'Patricia Mendoza Arango', usuario: 'patricia.mendoza' }] },
  { clave: 'samu', institucion: 'samu', nombre: 'SAMU Ayacucho', ubicacion: 'DIS-01', cobertura: TODOS,
    operadores: [
      { nombre: 'Elena Cárdenas Prado', usuario: 'elena.cardenas' },
      { nombre: 'Raúl Tenorio Huayta', usuario: 'raul.tenorio' },
      { nombre: 'Soporte de Plataforma SAMU', usuario: 'soporte.samu' },
    ] },
  { clave: 'serenazgo-huamanga', institucion: 'serenazgo', nombre: 'Base de Serenazgo de Huamanga', ubicacion: 'DIS-01', cobertura: ['DIS-01'],
    operadores: [{ nombre: 'Jorge Vargas Sulca', usuario: 'jorge.vargas' }] },
  { clave: 'serenazgo-sjb', institucion: 'serenazgo', nombre: 'Base de Serenazgo de San Juan Bautista', ubicacion: 'DIS-02', cobertura: ['DIS-02'],
    operadores: [{ nombre: 'Marleni Ccente Rojas', usuario: 'marleni.ccente' }] },
  { clave: 'serenazgo-carmen-alto', institucion: 'serenazgo', nombre: 'Base de Serenazgo de Carmen Alto', ubicacion: 'DIS-03', cobertura: ['DIS-03'],
    operadores: [{ nombre: 'Wilber Pomacanchari Ortiz', usuario: 'wilber.pomacanchari' }] },
  { clave: 'serenazgo-jn', institucion: 'serenazgo', nombre: 'Base de Serenazgo de Jesús Nazareno', ubicacion: 'DIS-04', cobertura: ['DIS-04'],
    operadores: [{ nombre: 'Yeni Allcca Bautista', usuario: 'yeni.allcca' }] },
  { clave: 'serenazgo-aac', institucion: 'serenazgo', nombre: 'Base de Serenazgo de Andrés Avelino Cáceres Dorregaray', ubicacion: 'DIS-05', cobertura: ['DIS-05'],
    operadores: [{ nombre: 'Edwin Taipe Guillén', usuario: 'edwin.taipe' }] },
];

export const ADMINISTRADORES: readonly PersonaSembrada[] = [
  { nombre: 'Ana Torres Sánchez', usuario: 'ana.torres' },
  { nombre: 'Soporte de Plataforma', usuario: 'soporte' },
];

export const CIUDADANOS: readonly PersonaSembrada[] = [
  { nombre: 'Fiorella Ramos Ochoa', usuario: 'fiorella.ramos' },
  { nombre: 'Luis Huancahuari Pérez', usuario: 'luis.huancahuari' },
  { nombre: 'Gladys Quispe Mitma', usuario: 'gladys.quispe' },
  { nombre: 'Rodrigo Cárdenas Loayza', usuario: 'rodrigo.cardenas' },
  { nombre: 'Maribel Ayala Gamboa', usuario: 'maribel.ayala' },
  { nombre: 'Kevin Sulca Prado', usuario: 'kevin.sulca' },
  { nombre: 'Nancy Ore Bendezú', usuario: 'nancy.ore' },
  { nombre: 'Alberto Huamán Rojas', usuario: 'alberto.huaman' },
];

/** Puntos urbanos a más de 250 m del borde de cada distrito (cartografía INEI de data/). */
export const PUNTOS: Readonly<Record<Distrito, readonly (readonly [number, number])[]>> = {
  'DIS-01': [[-13.16, -74.2225], [-13.1625, -74.2275], [-13.1575, -74.2275], [-13.1675, -74.23], [-13.155, -74.2225], [-13.1625, -74.2325], [-13.1575, -74.2325], [-13.1525, -74.2275]],
  'DIS-02': [[-13.1675, -74.2225], [-13.1675, -74.2175], [-13.1725, -74.215], [-13.1725, -74.21], [-13.1775, -74.2125], [-13.1775, -74.2075], [-13.175, -74.2025], [-13.1825, -74.2075]],
  'DIS-03': [[-13.1725, -74.225], [-13.1775, -74.2225], [-13.1825, -74.2225], [-13.1825, -74.2275], [-13.1825, -74.2175], [-13.1875, -74.2225], [-13.1875, -74.2275], [-13.1875, -74.2175]],
  'DIS-04': [[-13.155, -74.215], [-13.15, -74.2125], [-13.145, -74.2125], [-13.1425, -74.2175], [-13.14, -74.2125], [-13.1375, -74.22], [-13.135, -74.215], [-13.1375, -74.2075]],
  'DIS-05': [[-13.1625, -74.215], [-13.1625, -74.21], [-13.1575, -74.2075], [-13.1625, -74.205], [-13.1675, -74.205], [-13.1525, -74.205], [-13.1575, -74.2025], [-13.1625, -74.2]],
};

/**
 * Estado final de cada caso, alcanzado por los mismos endpoints que usa el panel:
 *   registrado  → nadie lo asumió todavía;
 *   revision    → asumido por la principal;
 *   verificado  → asumido y verificado (verificar publica en el mapa, decisión del 27/11/2026);
 *   publicado   → verificado (por tanto en el mapa) y en atención;
 *   atencion    → asumido y en atención, sin verificar;
 *   atendido    → cerrado como Atendido;
 *   descartado  → cerrado como Descartado.
 */
export type Flujo = 'registrado' | 'revision' | 'verificado' | 'publicado' | 'atencion' | 'atendido' | 'descartado';

export interface CasoSembrado {
  readonly clave: string;
  readonly categoria: string;
  readonly distrito: Distrito;
  readonly punto: number;
  readonly autor: number;
  readonly descripcion: string;
  /** Antigüedad del caso al terminar la siembra. Los publicados quedan dentro de los 7 días del mapa. */
  readonly dias: number;
  readonly horas?: number;
  readonly flujo: Flujo;
  readonly fotos?: readonly string[];
  readonly heridos?: 'si' | 'no' | 'no_se';
  readonly atencionMedica?: 'si' | 'no' | 'no_se';
  readonly evaluacion?: Readonly<Record<string, unknown>>;
  /** Precisión de SAMU sobre la evaluación sanitaria. */
  readonly precisionSamu?: Readonly<Record<string, unknown>>;
  /** Segundo operador de la sede principal (para mostrar el reparto de casos). */
  readonly segundoOperador?: boolean;
  readonly cierre?: string;
}

export const CASOS: readonly CasoSembrado[] = [
  // --- Recientes y publicados en el mapa (0 a 3 días) ---
  { clave: 'accidente-av-independencia', categoria: 'accidente-transito', distrito: 'DIS-01', punto: 0, autor: 0, dias: 0, horas: 3, flujo: 'publicado',
    descripcion: 'Choque entre un auto plateado y una camioneta en el cruce. Hay dos personas lesionadas en la vereda y el tránsito está detenido.',
    heridos: 'si', atencionMedica: 'si', evaluacion: { cantidadHeridos: 2, personaPrincipal: { signosVida: 'observados', consciente: 'si', sangrado: 'si' } },
    precisionSamu: { personaPrincipal: { sangrado: 'no' }, motivo: 'La unidad en el lugar controló la herida; se traslada al hospital regional por observación.' },
    fotos: ['accidente-transito-1.png'] },
  { clave: 'robo-celular-moto', categoria: 'robo', distrito: 'DIS-02', punto: 1, autor: 1, dias: 0, horas: 6, flujo: 'publicado',
    descripcion: 'Dos sujetos en moto arrebataron el celular a una estudiante en la avenida y huyeron hacia el mercado.', fotos: ['robo-2.png'] },
  { clave: 'incendio-vivienda', categoria: 'incendio', distrito: 'DIS-03', punto: 2, autor: 2, dias: 1, flujo: 'publicado',
    descripcion: 'Sale fuego y humo negro por la ventana de una vivienda. Los vecinos están sacando sus cosas a la calle.', fotos: ['incendio-1.png'] },
  { clave: 'inundacion-jiron', categoria: 'inundacion', distrito: 'DIS-02', punto: 4, autor: 3, dias: 1, horas: 5, flujo: 'publicado',
    descripcion: 'Por la lluvia, el canal se desbordó y el agua entró a tres casas. El jirón está cubierto hasta la rodilla.', fotos: ['inundacion-1.png', 'inundacion-2.png'] },
  { clave: 'asalto-plaza', categoria: 'asalto', distrito: 'DIS-01', punto: 3, autor: 4, dias: 2, flujo: 'publicado', segundoOperador: true,
    descripcion: 'Un encapuchado amenazó con un arma a un joven sentado en una banca de la plaza y le quitó el celular. Se fue caminando hacia el jirón.', fotos: ['asalto-1.png'] },
  { clave: 'vandalismo-local', categoria: 'vandalismo', distrito: 'DIS-04', punto: 1, autor: 5, dias: 2, horas: 8, flujo: 'publicado',
    descripcion: 'Pintaron la pared del local comunal y volcaron el tacho de basura durante la noche. Hay basura regada en la vereda.', fotos: ['vandalismo-1.png'] },
  { clave: 'deslizamiento-ladera', categoria: 'deslizamiento', distrito: 'DIS-05', punto: 2, autor: 6, dias: 3, flujo: 'publicado',
    descripcion: 'Cayó tierra y piedras de la ladera sobre la carretera. Un tramo quedó bloqueado y hay viviendas cerca del borde.', fotos: ['deslizamiento-1.png'] },

  // --- En curso, sin publicar ---
  { clave: 'emergencia-medica-vereda', categoria: 'emergencia-medica', distrito: 'DIS-01', punto: 4, autor: 7, dias: 0, horas: 2, flujo: 'atencion',
    descripcion: 'Un señor se desvaneció en la vereda. Respira, pero no responde bien cuando le hablan.',
    heridos: 'si', evaluacion: { cantidadHeridos: 1, personaPrincipal: { signosVida: 'observados', consciente: 'no', sangrado: 'no' } },
    fotos: ['emergencia-medica-1.png'] },
  { clave: 'pelea-discoteca', categoria: 'pelea', distrito: 'DIS-03', punto: 0, autor: 0, dias: 1, horas: 2, flujo: 'verificado',
    descripcion: 'Pelea entre varios jóvenes a la salida de un local. Uno quedó con un corte en la ceja.',
    heridos: 'si', evaluacion: { cantidadHeridos: 1 }, fotos: ['pelea-1.png'] },
  { clave: 'actividad-sospechosa-cochera', categoria: 'actividad-sospechosa', distrito: 'DIS-04', punto: 3, autor: 1, dias: 0, horas: 9, flujo: 'revision',
    descripcion: 'Un encapuchado lleva varios minutos manipulando la reja de una cochera en plena noche. Hay un auto estacionado cerca.', fotos: ['actividad-sospechosa-1.png'] },
  { clave: 'acoso-paradero', categoria: 'acoso', distrito: 'DIS-01', punto: 5, autor: 2, dias: 0, horas: 5, flujo: 'revision', segundoOperador: true,
    descripcion: 'Un hombre acorrala a una joven en el paradero y le dice groserías. Ya pasó otras tardes con otras estudiantes.', fotos: ['acoso-1.png'] },
  { clave: 'violencia-calle', categoria: 'violencia', distrito: 'DIS-02', punto: 6, autor: 3, dias: 0, horas: 4, flujo: 'atencion',
    descripcion: 'Un hombre está golpeando a una mujer contra la pared en la calle. Ella se cubre la cara y pide ayuda.',
    heridos: 'no_se', fotos: ['violencia-1.png'] },
  { clave: 'robo-celular-vereda', categoria: 'robo', distrito: 'DIS-01', punto: 3, autor: 4, dias: 0, horas: 1, flujo: 'registrado',
    descripcion: 'Un motociclista le arrebató el celular a una joven en la vereda y siguió de largo por la avenida.', fotos: ['robo-3.png'] },
  { clave: 'agresion-vereda', categoria: 'agresion', distrito: 'DIS-04', punto: 5, autor: 5, dias: 0, horas: 1, flujo: 'registrado',
    descripcion: 'Un hombre empujó contra la pared a otro en la vereda y lo amenazó. Los vecinos los separaron.',
    heridos: 'no', fotos: ['agresion-1.png'] },
  { clave: 'danos-sismo-pared', categoria: 'danos-sismo', distrito: 'DIS-01', punto: 6, autor: 6, dias: 1, horas: 1, flujo: 'verificado',
    descripcion: 'Después del temblor de la mañana se rajó la fachada de una casa de dos pisos y cayeron ladrillos a la vereda.', fotos: ['danos-sismo-1.png'] },

  // --- Cerrados (archivo e indicadores) ---
  { clave: 'robo-cartera', categoria: 'robo', distrito: 'DIS-01', punto: 7, autor: 7, dias: 6, flujo: 'atendido', fotos: ['robo-1.png'],
    descripcion: 'Un encapuchado jaloneó la cartera de una señora en la vereda y se la llevó corriendo hacia la avenida.',
    cierre: 'Personal de la comisaría recorrió la zona y recuperó los documentos; se registró la denuncia.' },
  { clave: 'accidente-moto-taxi', categoria: 'accidente-transito', distrito: 'DIS-02', punto: 2, autor: 0, dias: 8, flujo: 'atendido',
    descripcion: 'Un mototaxi se volcó al esquivar a un perro. El conductor tiene raspones en los brazos.',
    heridos: 'si', atencionMedica: 'si', evaluacion: { cantidadHeridos: 1, personaPrincipal: { signosVida: 'observados', consciente: 'si', sangrado: 'si' } },
    cierre: 'Se ordenó el tránsito y el conductor fue atendido en el lugar.' },
  { clave: 'incendio-pastizal', categoria: 'incendio', distrito: 'DIS-05', punto: 5, autor: 1, dias: 9, flujo: 'atendido',
    descripcion: 'Se quema el pastizal del cerro detrás de las últimas casas y el viento empuja el fuego hacia abajo.',
    cierre: 'Los bomberos controlaron el fuego antes de que llegara a las viviendas.' },
  { clave: 'vandalismo-parque', categoria: 'vandalismo', distrito: 'DIS-02', punto: 3, autor: 2, dias: 11, flujo: 'atendido', fotos: ['vandalismo-2.png'],
    descripcion: 'Un joven estaba pintando la pared del parque junto a las bancas. Ya hay varias pintas nuevas.',
    cierre: 'Serenazgo identificó la zona en sus recorridos y se coordinó la limpieza con la municipalidad.' },
  { clave: 'asalto-anochecer', categoria: 'asalto', distrito: 'DIS-03', punto: 6, autor: 3, dias: 12, flujo: 'atendido', fotos: ['asalto-2.png'],
    descripcion: 'Un sujeto con un arma acorraló a un hombre contra la pared al anochecer y le quitó la mochila.',
    cierre: 'Se revisaron las cámaras de la cuadra y el caso pasó a investigación.' },
  { clave: 'inundacion-calle-baja', categoria: 'inundacion', distrito: 'DIS-04', punto: 4, autor: 4, dias: 14, flujo: 'atendido',
    descripcion: 'La calle baja se llenó de agua y lodo después del aguacero de la tarde.',
    cierre: 'Se despejó el sumidero y el agua bajó durante la noche.' },
  { clave: 'emergencia-medica-plaza', categoria: 'emergencia-medica', distrito: 'DIS-01', punto: 1, autor: 5, dias: 15, flujo: 'atendido',
    descripcion: 'Una señora se cayó en las gradas de la plaza y no puede pararse. Le duele mucho la cadera.',
    heridos: 'si', evaluacion: { cantidadHeridos: 1, personaPrincipal: { signosVida: 'observados', consciente: 'si', sangrado: 'no' } },
    cierre: 'La paciente fue trasladada estable al hospital regional.' },
  { clave: 'violencia-plaza', categoria: 'violencia', distrito: 'DIS-04', punto: 0, autor: 6, dias: 17, flujo: 'atendido', fotos: ['violencia-2.png'],
    descripcion: 'Un hombre golpeó a su pareja en la plaza y se fue caminando. Ella quedó con un golpe en el brazo.',
    heridos: 'si', evaluacion: { cantidadHeridos: 1 },
    cierre: 'La víctima recibió orientación y se derivó el caso al Centro Emergencia Mujer.' },
  { clave: 'robo-cables', categoria: 'robo', distrito: 'DIS-05', punto: 3, autor: 7, dias: 19, flujo: 'atendido',
    descripcion: 'Cortaron y se llevaron el cableado del alumbrado de toda la cuadra.',
    cierre: 'Se informó a la empresa eléctrica y se reforzó el patrullaje nocturno.' },
  { clave: 'actividad-sospechosa-noche', categoria: 'actividad-sospechosa', distrito: 'DIS-01', punto: 2, autor: 0, dias: 7, flujo: 'descartado',
    descripcion: 'Personas forcejeando con la reja de una cochera a medianoche.',
    cierre: 'El patrullaje confirmó que eran los propietarios cambiando la cerradura.' },
  { clave: 'pelea-cancha', categoria: 'pelea', distrito: 'DIS-02', punto: 5, autor: 1, dias: 10, flujo: 'descartado',
    descripcion: 'Discusión fuerte entre dos equipos al terminar el partido en la losa deportiva.',
    cierre: 'Al llegar, la discusión ya había terminado sin heridos.' },
];
