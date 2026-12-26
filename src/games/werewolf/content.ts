import type { GameContent } from '../types';

/**
 * The deck is the question every phone without a power answers at night, always by pointing at a
 * player. It is there so that everybody is tapping at the same time.
 */
const QUESTIONS: Record<string, string[]> = {
    sospechas: [
        '¿Quién tiene más cara de lobo ahora mismo?',
        '¿Quién miente mejor de esta mesa?',
        '¿A quién se le nota todo en la cara?',
        '¿Quién está demasiado tranquilo?',
        '¿Quién ha hablado menos de la cuenta?',
        '¿Quién acusaría a su propia sombra?',
        '¿En quién confiarías con los ojos cerrados?',
        '¿Quién se pondría de los nervios siendo lobo?',
        '¿Quién sería el lobo más peligroso?',
        '¿Quién se delataría riéndose?',
        '¿Quién votaría a boleo?',
        '¿A quién no comprarías un coche de segunda mano?',
        '¿Quién convencería al pueblo de cualquier cosa?',
        '¿Quién tiene una coartada preparada desde ayer?',
        '¿Quién va a cambiar de opinión tres veces mañana?',
        '¿Quién guardaría peor un secreto?',
        '¿A quién le brillan los ojos con la luna llena?',
        '¿Quién acusa primero para que no le acusen?',
        '¿Quién se ha reído en mal momento?',
        '¿Quién sabe más de lo que cuenta?',
        '¿Quién sería la persona más fácil de engañar?',
        '¿A quién seguirías si diera órdenes?',
        '¿Quién te pediría el voto con más cara dura?',
        '¿Quién se está haciendo el inocente?',
        '¿Quién sobrevivirá hasta el final?',
        '¿Quién huele a perro mojado?',
        '¿A quién vigilarías mañana?',
        '¿Quién defendería a un lobo sin darse cuenta?',
        '¿Quién resolvería el misterio en cinco minutos?',
        '¿Quién lo va a embrollar todo?',
        '¿Quién sería la mejor pareja de detectives contigo?',
        '¿Quién se tomaría una acusación como algo personal?',
        '¿Quién lleva toda la noche actuando?',
        '¿Quién aguanta mejor una mirada fija?',
    ],
    convivencia: [
        '¿Quién llega tarde y además trae excusa?',
        '¿Quién contesta los mensajes tres días después?',
        '¿Quién dice «cinco minutos» y son cuarenta?',
        '¿Quién pide postre «para compartir» y no comparte?',
        '¿Quién se queda dormido en todas las películas?',
        '¿Quién manda audios que parecen pódcast?',
        '¿Quién se comería la última croqueta sin preguntar?',
        '¿Quién tiene más pestañas abiertas en el navegador?',
        '¿Quién llora con los anuncios?',
        '¿Quién pierde las llaves dentro de su propia casa?',
        '¿Quién baila mejor cuando cree que nadie mira?',
        '¿Quién destripa finales de series sin querer?',
        '¿Quién hace la maleta diez minutos antes de salir?',
        '¿Quién discutiría con un camarero por un hielo?',
        '¿Quién saluda a todo el barrio?',
        '¿Quién se ríe de sus propios chistes?',
        '¿Quién lleva de todo en el bolso o en la mochila?',
        '¿Quién se perdería con el mapa abierto?',
        '¿Quién adoptaría a todos los perros del parque?',
        '¿Quién lee las instrucciones hasta el final?',
        '¿Quién monta un mueble y le sobran piezas?',
        '¿Quién canta en la ducha con público y todo?',
        '¿Quién se apunta al gimnasio en enero?',
        '¿Quién cuenta la misma anécdota dos veces en una cena?',
        '¿Quién regala siempre lo que le gustaría recibir?',
        '¿Quién se enfada jugando al parchís?',
        '¿Quién cocina de maravilla y ensucia toda la cocina?',
        '¿Quién se va de las fiestas sin despedirse?',
        '¿Quién paga siempre «y luego me hacéis Bizum»?',
        '¿Quién habla con sus plantas?',
        '¿Quién tiene el móvil siempre al 3 %?',
        '¿Quién convertiría una cena tranquila en un karaoke?',
    ],
    aventuras: [
        '¿Quién sobreviviría a un apocalipsis zombi?',
        '¿Quién caería el primero en una película de miedo?',
        '¿Quién planearía el atraco perfecto?',
        '¿Quién activaría la alarma en pleno atraco?',
        '¿Con quién te irías a una isla desierta?',
        '¿Quién se haría amigo del extraterrestre?',
        '¿Quién abriría la puerta del sótano encantado?',
        '¿Quién ganaría un concurso de supervivencia?',
        '¿Quién domaría un dragón a base de paciencia?',
        '¿Quién se perdería en un laberinto de setos?',
        '¿Quién negociaría con los piratas?',
        '¿Quién acabaría siendo el jefe de los piratas?',
        '¿Quién pilotaría un avión si no hubiera más remedio?',
        '¿Quién encontraría el tesoro por pura casualidad?',
        '¿Quién pulsaría el botón rojo que pone «no pulsar»?',
        '¿Quién discutiría con un fantasma por el alquiler?',
        '¿Quién sería el villano con mejor discurso?',
        '¿Quién llevaría chanclas a subir una montaña?',
        '¿Quién sería el primero en llegar a Marte?',
        '¿Quién volvería de Marte por no tener cobertura?',
        '¿Quién se colaría en una boda ajena?',
        '¿Quién fundaría su propio país?',
        '¿Quién sería la reina o el rey de ese país?',
        '¿Quién te rescataría a las cuatro de la mañana?',
        '¿Quién se enfrentaría a un ganso enfadado?',
        '¿Quién se comería la seta que nadie conoce?',
        '¿Quién encendería fuego con dos palos?',
        '¿Quién viajaría al pasado solo por cotillear?',
        '¿Quién perdería la máquina del tiempo aparcándola?',
        '¿Quién haría de cebo por el grupo?',
        '¿Quién sería espía sin que nadie sospechara?',
        '¿Quién olvidaría la clave secreta?',
    ],
    picante: [
        '¿Quién liga sin enterarse?',
        '¿Quién ha escrito a un ex esta semana?',
        '¿Quién tiene la peor historia de una primera cita?',
        '¿Quién se enamora cada verano?',
        '¿Quién besa mejor, a ojo?',
        '¿Quién haría match con su jefe sin darse cuenta?',
        '¿Quién borra los mensajes justo después de enviarlos?',
        '¿Quién se declararía con una canción?',
        '¿Quién se escaparía por la ventana de una mala cita?',
        '¿Quién tiene un tonteo del que no ha hablado?',
        '¿Quién manda «¿estás despierto?» a las tres?',
        '¿Quién guarda capturas comprometedoras?',
        '¿Quién se liaría con alguien solo por su acento?',
        '¿Quién tiene más peligro con dos copas?',
        '¿Quién se pondría rojo jugando a verdad o reto?',
        '¿Quién ha mirado hoy el perfil de alguien «sin querer»?',
        '¿Quién haría un baile sensual y acabaría en el fisio?',
        '¿Quién se llevaría a alguien a casa y le enseñaría su colección de sellos?',
        '¿Quién tendría un lío en una despedida?',
        '¿Quién pone velas y luego hace saltar la alarma?',
        '¿Quién cambia de tema cuando sale su vida amorosa?',
        '¿Quién sería infiel a una dieta, pero nunca a una persona?',
        '¿Quién tiene la mirada más seductora de la mesa?',
        '¿Quién usaría una frase de ligar de los noventa?',
    ],
};

const normalize = (text: string): string => text.trim().toLowerCase().replace(/\s+/g, ' ');
const MAX_QUESTION = 90;

export const werewolfContent: GameContent<string> = {
    packs: QUESTIONS,
    idOf: normalize,
    // One a night: enough for the longest game without hearing one twice.
    minItems: 18,
    custom: {
        placeholder: '¿Quién se comería el último trozo de pizza?',
        help: 'Una pregunta por línea. Se responde señalando a alguien de la mesa.',
        maxItems: 200,
        parseLine: (line) => {
            const text = line.trim();
            return text.length >= 5 && text.length <= MAX_QUESTION ? text : null;
        },
    },
};

/** What the phones with nothing to decide choose between before dawn. */
export interface Either {
    text: string;
    a: string;
    b: string;
}

export const EITHERS: readonly Either[] = [
    { text: 'Oyes un aullido.', a: 'Me tapo con la manta', b: 'Me asomo a la ventana' },
    { text: 'Llaman a la puerta a las cuatro.', a: 'Abro', b: 'No estoy en casa' },
    { text: 'Hay huellas en el jardín.', a: 'Las sigo', b: 'Las barro' },
    { text: 'Te ofrecen un amuleto contra lobos.', a: 'Lo compro', b: 'Regateo' },
    { text: 'Tu vecino vuelve con barro en las botas.', a: 'Pregunto', b: 'Apunto la hora' },
    { text: 'Encuentras un hueso en la sopa.', a: 'Repito plato', b: 'Llamo al alguacil' },
    { text: 'Mejor arma contra un lobo:', a: 'Una sartén', b: 'Un discurso muy largo' },
    { text: 'Mejor escondite:', a: 'El armario', b: 'El pajar' },
    { text: 'Para no dormirte:', a: 'Café', b: 'Cotillear' },
    { text: 'El gato mira fijamente a la pared.', a: 'Miro yo también', b: 'Cambio de casa' },
    { text: 'Hay luz en el molino abandonado.', a: 'Voy a ver', b: 'Mando a otro' },
    { text: 'Oyes tu nombre en el bosque.', a: 'Contesto', b: 'Me cambio el nombre' },
    { text: 'La campana suena sola.', a: 'Es el viento', b: 'Es el fin' },
    { text: 'Mañana hay asamblea.', a: 'Llego con pruebas', b: 'Llego con churros' },
    { text: 'Un lobo te pide azúcar.', a: 'Se la doy', b: 'Solo tengo sacarina' },
    { text: 'Tu plan para el invierno:', a: 'Más leña', b: 'Otro pueblo' },
    { text: 'Ves dos ojos brillantes.', a: 'Saludo', b: 'Corro' },
    { text: 'Te toca hacer guardia.', a: 'Con silbato', b: 'Con almohada' },
    { text: 'Hay un rumor sobre ti.', a: 'Lo desmiento', b: 'Lo mejoro' },
    { text: 'La posada cierra tarde.', a: 'La última', b: 'A casa' },
    { text: 'Un cuervo te sigue.', a: 'Le pongo nombre', b: 'Le pongo una denuncia' },
    { text: 'Falta una gallina.', a: 'Ha sido el lobo', b: 'Ha sido la gallina' },
    { text: 'Niebla cerrada.', a: 'Atajo por el bosque', b: 'Rodeo de dos horas' },
    { text: 'Te regalan una capa roja.', a: 'Me la pongo', b: 'La devuelvo ya' },
    { text: 'La abuela tiene los dientes muy grandes.', a: 'Se lo digo', b: 'Me voy marchando' },
    { text: 'El alcalde pide voluntarios.', a: 'Levanto la mano', b: 'Me ato el zapato' },
    { text: 'Encuentras un diario ajeno.', a: 'Lo devuelvo', b: 'Leo solo el final' },
    { text: 'Luna llena.', a: 'Qué bonita', b: 'Qué mala pinta' },
    { text: 'Alguien rasca la puerta.', a: 'Será el perro', b: 'No tengo perro' },
    { text: 'En el sótano hay un ruido.', a: 'Bajo con una vela', b: 'Alquilo el sótano' },
];

const TALES = {
    quiet: [
        'Amanece y no falta nadie. Hay quien ha contado dos veces, por si acaso.',
        'Buenos días a todos, y lo de «todos» es literal. Qué raro.',
        'El panadero ha hecho pan para todos y no ha sobrado. Buena señal.',
        'Ni un rasguño. Solo un ruido de tripas muy sospechoso.',
        'Anoche no pasó nada. Al menos, nada que alguien quiera contar.',
        'El gallo canta, la gente se saluda y nadie se fía de nadie.',
        'Todos en la plaza, con ojeras y con teorías.',
        'Noche tranquila. Las puertas tienen arañazos, pero eso ya lo pinta alguien.',
        'Se han pasado lista tres veces y sale bien. Alguien pide una cuarta.',
        'Los lobos se han quedado con hambre. Hoy estarán de mal humor.',
        'Amanece sin novedad. El enterrador ha vuelto a la cama.',
        'Aquí no falta nadie. Sobra alguien, eso sí.',
    ],
    one: [
        '{n} no ha bajado a desayunar. Y hoy había churros.',
        'A la puerta de {n} solo queda una zapatilla. La izquierda.',
        '{n} dejó una nota: «Vuelvo en cinco minutos». Eso fue hace siete horas.',
        'El perro de {n} ha venido a la plaza sin compañía. Mala cosa.',
        '{n} salió a por leña. La leña ha vuelto; {n}, no.',
        'La cama de {n} está hecha. Y {n} no hacía la cama jamás.',
        'A {n} le gustaba pasear de noche. Era un gusto discutible.',
        'El café de {n} se enfría en la mesa. Alguien ya se lo está bebiendo.',
        '{n} oyó un ruido y dijo: «Voy a mirar». Últimas palabras de manual.',
        'Han encontrado el gorro de {n} en el bosque. El resto de {n} no aparece.',
        'Hoy el coro canta sin {n}. Suena mejor, pero no es momento de decirlo.',
        '{n} debía dinero a medio pueblo. Medio pueblo está desolado.',
        'La ventana de {n} estaba abierta. Con lo que cuesta calentar una casa.',
        '{n} ya no contesta en el grupo. Y tenía el doble tic azul.',
        'Silencio en casa de {n}. Ni ronquidos, y mira que se oían.',
        '{n} apostó a que los lobos no existían. Ha perdido la apuesta.',
        'El cartero no sabe qué hacer con las cartas de {n}. Todas son facturas.',
        '{n} pidió turno para hablar en la asamblea de hoy. Queda libre.',
        'Alguien ha dejado flores en casa de {n}. Y alguien se ha llevado la tele.',
        'Huellas grandes hasta la casa de {n}. Ninguna de vuelta con {n}.',
    ],
    many: [
        '{n} tenían planes para hoy. Se cancelan.',
        'Faltan {n}. El desayuno de hoy viene con raciones de más.',
        'La plaza está medio vacía: ni rastro de {n}.',
        'Se buscan voluntarios para regar las plantas de {n}.',
        'Noche movidita. {n} no pasan lista.',
        'El campanero ha tocado una vez por cada ausencia: {n}. Le duele el brazo.',
        '{n} han dejado el pueblo sin decir adiós, y no parece cosa suya.',
        'Hoy sobran sillas en la asamblea: las de {n}.',
        'Hay varias puertas abiertas y nadie dentro. Eran las casas de {n}.',
        'Hay velas encendidas en la iglesia, y no por romanticismo: por {n}.',
    ],
    night: [
        'Cae la noche. Mirad todos el móvil, que aquí no duerme nadie.',
        'Se apagan las luces. Todos al móvil, y nada de cotillear el de al lado.',
        'El pueblo echa el cerrojo. Cada uno a lo suyo, y en silencio.',
        'Sale la luna. Algunos bostezan; otros tienen hambre.',
        'Es de noche y se oye un aullido. O un vecino en la ducha.',
        'Última ronda en la posada. Todos a casa, todos al móvil.',
        'La niebla cubre la plaza. Buen momento para poner cara de póker.',
        'Otra noche más. Quedan menos camas ocupadas.',
    ],
    dawn: [
        'Falta poco para el alba. Queda una última decisión.',
        'Las cuatro de la mañana: la hora de los remordimientos y de las pociones.',
        'Algo se ha movido en la oscuridad. Mirad qué habéis averiguado.',
        'El gallo calienta la voz. Una última cosa antes de que amanezca.',
        'Todavía es de noche, pero ya hay secretos nuevos.',
        'Crujen las tablas del suelo. Terminad lo que tengáis entre manos.',
    ],
    out: [
        'El pueblo ha hablado: {n} hace la maleta.',
        'Decidido: {n} deja el pueblo hoy mismo. Sin derecho a bocadillo.',
        'Se acabó el juicio. {n} se va entre murmullos.',
        'Las antorchas señalan a {n}. Nadie recuerda quién ha traído antorchas.',
        '{n} pide el recuento. El recuento sale igual.',
        'La asamblea acompaña a {n} hasta la salida del pueblo, muy educadamente.',
        '{n} deja la llave en el buzón. Era eso o las horcas.',
        'Por mayoría y con mala conciencia: fuera {n}.',
    ],
    spared: [
        'Mucho grito y ninguna decisión. Hoy no se va nadie.',
        'El pueblo no se aclara. Los lobos toman nota.',
        'Reunión larguísima, resultado: ninguno. Como todas.',
        'Nadie sale del pueblo. Que cada uno cierre bien la puerta.',
        'Se levanta la sesión sin culpables. Alguien respira muy aliviado.',
    ],
} as const;

export const TALE_COUNTS = Object.fromEntries(
    Object.entries(TALES).map(([kind, lines]) => [kind, lines.length]),
);

/** «Ana, Bea y Carlos». */
export const listNames = (names: readonly string[]): string =>
    names.length < 2 ? (names[0] ?? '') : `${names.slice(0, -1).join(', ')} y ${names.at(-1)}`;

/**
 * The seed changes with each game and the day with each night, so a line cannot come up twice
 * until its list is spent.
 */
const nth = <T>(list: readonly T[], seed: number, day: number): T =>
    list[(seed + day) % list.length];

export const taleOf = (
    kind: keyof typeof TALES,
    seed: number,
    day: number,
    names: readonly string[] = [],
): string => nth<string>(TALES[kind], seed, day).replaceAll('{n}', listNames(names));

export const eitherOf = (seed: number, day: number): Either => nth(EITHERS, seed, day);
