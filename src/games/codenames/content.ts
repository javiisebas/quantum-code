import type { GameContent } from '../types';
import { BOARD_SIZE, plain } from './domain';

/** What fits on a card, on the board and on a phone. */
export const MAX_WORD_LENGTH = 14;

/** A card is one or two words. */
export const parseWord = (line: string): string | null => {
    const word = line.trim().replace(/\s+/g, ' ');
    if (!/\p{L}/u.test(word) || word.length > MAX_WORD_LENGTH) return null;
    return word.split(' ').length <= 2 ? word : null;
};

const list = (words: string): string[] =>
    words.split(',').map((word) => word.trim().replace(/\s+/g, ' '));

const PACKS: Record<string, string[]> = {
    clasico: list(`
        abogado, aceite, África, agente, agua, águila, aguja, agujero, aire, Alemania, algodón,
        alianza, Alpes, ambulancia, América, ángel, anillo, Antártida, antorcha, araña, archivo,
        arco, Argentina, artículo, as, Atlántida, azteca, baile, bala, ballena, banco, banda,
        baño, barco, barra, batería, Berlín, Bermudas, bicho, blanco, bloque, boca, bola, bolsa,
        bomba, bosque, bota, botella, botón, brazo, bruja, caballero, caballo, cabeza, cabina,
        cabo, cactus, cadena, caja, cama, cámara, cambio, campana, campo, canal, canguro, canto,
        caña, capa, capital, cara, caravana, carga, carrera, carro, carta, casco, casino, caza,
        cementerio, centauro, centro, Cervantes, chocolate, choque, chuleta, científico, cinta,
        cinturón, círculo, clase, coche, cocinero, coco, código, cola, columna, cometa, compás,
        concierto, conejo, copa, corazón, corneta, corona, corredor, corriente, corte, cresta,
        cromo, cruz, cuadro, cuarto, cubierta, cubo, cuchillo, cuello, cuerda, cuerno, cura,
        dama, delta, destino, día, diamante, diana, diario, diente, dinosaurio, disco, don,
        dragón, duende, Egipto, embajada, emperador, enano, enfermedad, enfermera, enlace,
        escorpión, espacio, espía, estación, estadio, estado, estrella, estudio, etiqueta,
        Europa, falda, fantasma, faro, ficha, fiesta, figura, flauta, flecha, foso, Francia,
        frente, fuego, fuente, fuerza, furgoneta, gancho, gato, genio, gigante, golfo,
        golondrina, golpe, goma, góndola, gota, grado, granada, grano, Grecia, grifo, guante,
        guardia, guerra, gusano, helado, helicóptero, hielo, hierba, hoja, Hollywood, hospital,
        hotel, iglesia, imán, India, índice, Inglaterra, Italia, jarra, juicio, kiwi, ladrón,
        Lago Ness, láser, látigo, lengua, león, libra, lima, limusina, línea, lista, llama,
        llave, lomo, Londres, luna, luz, maestro, magia, Malta, mancha, mando, manga, mango,
        mano, manzana, mañana, marca, marcha, marfil, masa, máscara, mazo, médico, Mercurio,
        mesa, metro, México, micro, microscopio, millonario, mina, misil, modelo, módulo,
        monitor, mono, mortero, Moscú, motor, muelle, muerte, muñeca, muro, naranja, nave,
        nieve, Nilo, ninja, noche, nota, nudo, Nueva York, volcán, obra, ojo, ola, Olimpo,
        ópera, orden, órgano, ornitorrinco, oro, oso, pala, palma, pantalla, papel, paracaídas,
        pase, paso, pasta, pastel, pavo, Pekín, película, pelotón, pendiente, perro, pez, pico,
        pie, pieza, pila, piloto, pincho, pingüino, pinta, piña, pirámide, pirata, pista,
        pistola, placa, plano, planta, plátano, playa, plomo, pluma, policía, polo, portada,
        portero, potro, prensa, prima, princesa, puente, puerto, pulpo, pulso, punta, punto,
        radio, rascacielos, ratón, rayo, red, regla, reina, reserva, revolución, rey, robot,
        rojo, Roma, ronda, rosa, ruleta, sable, salsa, satélite, Saturno, señal, serie,
        serpiente, sierra, silla, sirena, sobre, soldado, suerte, superhéroe, tabla, tableta,
        taco, tacto, talón, tanque, tapa, tarde, teatro, teclado, telescopio, testigo, tiempo,
        tienda, tierra, Tokio, topo, torre, trama, tronco, tubería, tubo, unicornio, vacío,
        vado, vampiro, vela, veneno, Venus, vestido, vida, vidrio, viento, yema, zanahoria,
        zapato, contrabando, marciano, buzo, Sáhara, gato montés, banquillo, carrete, clave,
        colmena, cuña, espina, grúa, lente, llanta, marco, molino, nube, percha, plancha, raíz,
        sello, tecla, timbre, tornillo, valla, viga, yate, zócalo
    `),
    comida: list(`
        paella, gazpacho, croqueta, tortilla, jamón, chorizo, morcilla, churro, porra, turrón,
        polvorón, roscón, flan, natillas, torrija, queso, membrillo, aceituna, anchoa, boquerón,
        gamba, mejillón, calamar, bacalao, sardina, lenteja, garbanzo, cocido, fabada, callos,
        arroz, macarrones, pizza, hamburguesa, sushi, kebab, ensalada, tomate, cebolla, ajo,
        pimiento, berenjena, calabacín, calabaza, espinaca, champiñón, sandía, melón, fresa,
        cereza, uva, limón, higo, aguacate, almendra, nuez, pan, bocadillo, mantequilla,
        mayonesa, mostaza, vinagre, pimienta, canela, vainilla, miel, galleta, magdalena,
        cruasán, tarta, bizcocho, café, té, zumo, horchata, sidra, vermú, cerveza, vino,
        sangría, licor, camarero, propina, mantel, servilleta, cuchara, tenedor, sartén, olla,
        horno, barbacoa, delantal, receta, merienda, aperitivo, resaca, sobremesa
    `),
    pantallas: list(`
        guion, estreno, taquilla, palomitas, secuela, tráiler, doblaje, subtítulo, villano,
        protagonista, extra, director, claqueta, foco, plató, telenovela, concurso, presentador,
        anuncio, telediario, maratón, temporada, capítulo, final, spoiler, zombi, mafia,
        vaquero, detective, galaxia, sable láser, máquina, androide, supervillano, dibujos,
        videojuego, consola, partida, nivel, jefe final, tutorial, avatar, streaming, directo,
        seguidor, influencer, meme, filtro, selfi, viral, podcast, guitarra, piano, violín,
        tambor, saxofón, micrófono, altavoz, auriculares, vinilo, estribillo, letra, gira, bis,
        fan, autógrafo, camerino, telonero, festival, coro, rap, flamenco, reguetón, rumba,
        tango, karaoke, bolero, óscar, alfombra roja, paparazzi, portátil, contraseña,
        algoritmo, emoji, pódium
    `),
    viajes: list(`
        maleta, mochila, pasaporte, aduana, visado, vuelo, escala, retraso, azafata,
        turbulencia, equipaje, embarque, aeropuerto, billete, andén, vagón, túnel, autopista,
        peaje, gasolinera, rotonda, atasco, mapa, brújula, guía, turista, recuerdo, postal,
        crucero, ferri, camarote, ancla, isla, bahía, acantilado, cala, sombrilla, chiringuito,
        bañador, chanclas, crema solar, toalla, medusa, socorrista, marea, surf, flotador,
        castillo, muralla, catedral, mezquita, museo, ruinas, coliseo, camping, cantimplora,
        hoguera, refugio, cima, glaciar, esquí, telesilla, desierto, oasis, camello, safari,
        selva, cascada, géiser, París, Venecia, Lisboa, Sevilla, Barcelona, Madrid, Bilbao,
        Canarias, Ibiza, Galicia, Japón, China, Australia, Brasil, Cuba, Perú, Noruega,
        Islandia, Marruecos, Turquía, Irlanda, Suiza, Las Vegas, resort, recepción, minibar,
        albergue
    `),
    casa: list(`
        sofá, alfombra, cortina, persiana, lámpara, enchufe, bombilla, interruptor, espejo,
        lavadora, secadora, nevera, microondas, aspiradora, escoba, fregona, recogedor, trapo,
        detergente, lejía, ducha, bañera, champú, peine, secador, cepillo, almohada, manta,
        sábana, colchón, despertador, armario, cajón, estantería, desván, sótano, trastero,
        garaje, balcón, terraza, felpudo, buzón, ascensor, escalera, vecino, portal, mudanza,
        alquiler, hipoteca, factura, martillo, alicates, taladro, clavo, pegamento, tijeras,
        grapadora, bolígrafo, lápiz, cuaderno, agenda, calendario, reunión, oficina, becario,
        nómina, currículum, entrevista, vacaciones, huelga, impresora, fotocopia, examen,
        recreo, pizarra, tiza, deberes, profesora, pupitre, matrícula, diploma, siesta,
        fontanero, peluquero, cartero, bombero, jardinero, paraguas, mechero, linterna,
        monedero, llavero
    `),
    naturaleza: list(`
        vaca, cerdo, oveja, cabra, gallina, gallo, pato, burro, toro, lobo, zorro, ciervo,
        jabalí, ardilla, erizo, murciélago, búho, cuervo, paloma, gaviota, cigüeña, loro,
        avestruz, tiburón, delfín, orca, foca, cangrejo, caracol, tortuga, rana, sapo, lagarto,
        camaleón, cocodrilo, elefante, jirafa, cebra, hipopótamo, rinoceronte, tigre, pantera,
        gorila, koala, panda, hormiga, abeja, avispa, mosquito, mosca, mariposa, libélula,
        grillo, cucaracha, garrapata, polilla, margarita, girasol, tulipán, amapola, lavanda,
        ortiga, trébol, musgo, helecho, bambú, palmera, pino, roble, olivo, bellota, piedra,
        arena, barro, cueva, montaña, valle, río, laguna, pantano, tormenta, trueno, relámpago,
        granizo, niebla, arcoíris, terremoto, huracán, sequía, inundación, amanecer, eclipse,
        otoño, primavera, invierno, verano, nido, telaraña, pezuña, colmillo, cosecha, tractor,
        pastor, rebaño, establo
    `),
    historias: list(`
        Zeus, Hércules, Troya, minotauro, cíclope, laberinto, oráculo, titán, Cupido, Pandora,
        Ícaro, momia, faraón, esfinge, papiro, gladiador, legión, senador, Cleopatra, Napoleón,
        vikingo, samurái, guerrero, armadura, escudo, lanza, espada, arquero, torneo, bufón,
        mazmorra, trono, reino, hada, ogro, trol, elfo, gnomo, hechizo, poción, varita,
        calabozo, madrastra, cenicienta, caperucita, pinocho, lobo feroz, Aladino, Merlín,
        Excalibur, Drácula, Frankenstein, hombre lobo, exorcista, ouija, péndulo, profecía,
        horóscopo, tarot, maldición, amuleto, reliquia, tesoro, corsario, galeón, isla desierta,
        parche, garfio, secta, enigma, coartada, huella, lupa, sospechoso, mayordomo, inspector,
        crimen, misterio, ritual, alquimia, inquisición, pergamino, catapulta, caravela,
        conquista, trinchera, submarino, guillotina, imperio, sultán, zar, dinastía, Quijote,
        Sancho
    `),
    picante: list(`
        beso, lengüetazo, caricia, cosquillas, abrazo, susurro, pijama, lencería, tanga,
        sujetador, tacones, medias, esposas, antifaz, guiño, masaje, jacuzzi, candelabro, champán,
        chupito, gin-tonic, cubata, coctelera, discoteca, reservado, after, garito, ligue, match,
        ghosting, ex, amante, celos, infiel, soltero, suegra, boda, despedida, divorcio,
        preliminares, orgasmo, gemido, condón, vibrador, lubricante, juguete, fantasía, fetiche,
        striptease, barra fija, póster, desnudo, nudista, bikini, topless, escote, ombligo,
        cadera, culo, muslo, pezón, bigote, tatuaje, piercing, seducción, piropo, flechazo,
        química, morbo, pecado, tentación, secreto, mentira, promesa, excusa, mensaje, foto
        borrosa, videollamada, bloqueado, sofá cama, motel, vestuario, gimnasio, sudor, perfume,
        pintalabios, chupetón, moratón, afrodisíaco, ostras, trío, Kamasutra, serenata
    `),
};

export const codenamesContent: GameContent<string> = {
    packs: PACKS,
    idOf: plain,
    minItems: BOARD_SIZE,
    custom: {
        placeholder: 'croqueta',
        help: `Una palabra por línea (o dos), de hasta ${MAX_WORD_LENGTH} letras.`,
        maxItems: 300,
        parseLine: parseWord,
    },
};
