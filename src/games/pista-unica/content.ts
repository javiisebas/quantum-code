import type { GameContent } from '../types';
import { normalize } from './compare';

const MAX_WORD_LENGTH = 30;
const MAX_WORD_PARTS = 4;

/** «Lo vuestro»: one word, or a short name, per line. */
export const parseWord = (line: string): string | null => {
    const word = line.trim().replace(/\s+/g, ' ');
    const isWord =
        normalize(word).length >= 2 &&
        word.length <= MAX_WORD_LENGTH &&
        word.split(' ').length <= MAX_WORD_PARTS;
    return isWord ? word : null;
};

const words = (list: string): string[] =>
    list.split(',').map((word) => word.trim().replace(/\s+/g, ' '));

// Words that open several doors at once: with only one way in, every clue would be the same.
const PACKS: Record<string, string[]> = {
    esenciales: words(`
        Puente, Espejo, Fuego, Corona, Sombra, Reloj, Llave, Isla, Tormenta, Escalera, Globo, Mapa,
        Tesoro, Fantasma, Pirata, Robot, Castillo, Dragón, Luna, Volcán, Máscara, Cadena, Bandera,
        Ancla, Vela, Túnel, Laberinto, Imán, Cohete, Campana, Brújula, Trono, Jaula, Diamante,
        Estrella, Nube, Rueda, Martillo, Ventana, Sirena, Bruja, Gigante, Espía, Payaso, Momia,
        Vampiro, Zombi, Planeta, Rayo, Hielo, Oro, Veneno, Burbuja, Muralla, Eco, Nudo, Huella,
        Semáforo, Ascensor, Paraguas, Linterna, Trampa, Secreto, Sueño, Silencio, Risa, Magia, Sangre,
        Cicatriz, Hueso
    `),
    comida: words(`
        Paella, Croqueta, Tortilla, Queso, Chocolate, Limón, Cebolla, Ajo, Miel, Aceituna, Jamón,
        Sushi, Hamburguesa, Pizza, Helado, Churros, Turrón, Gazpacho, Sandía, Plátano, Aguacate,
        Tomate, Picante, Azúcar, Sal, Pimienta, Huevo, Leche, Café, Cerveza, Vino, Champán, Mojito,
        Galleta, Magdalena, Palomitas, Chicle, Caramelo, Piruleta, Espaguetis, Lentejas, Sopa,
        Bocadillo, Calabaza, Zanahoria, Guisante, Coco, Piña, Fresa, Cereza, Melón, Seta, Pulpo,
        Gamba, Sardina, Caracoles, Mantequilla, Mermelada, Vinagre, Sartén, Nevera, Tenedor, Barbacoa,
        Buffet
    `),
    naturaleza: words(`
        Elefante, Jirafa, Pingüino, Camaleón, Tiburón, Ballena, Delfín, Medusa, Cangrejo, Tortuga,
        Cocodrilo, Serpiente, Rana, Murciélago, Búho, Loro, Pavo real, Cisne, Paloma, Gaviota,
        Avestruz, Gallina, Vaca, Oveja, Cabra, Burro, Caballo, Camello, Cebra, León, Mono, Oso panda,
        Lobo, Zorro, Erizo, Conejo, Ardilla, Hormiga, Abeja, Mariposa, Mosquito, Araña, Escorpión,
        Canguro, Koala, Perezoso, Dinosaurio, Girasol, Rosa, Cactus, Bosque, Desierto, Selva, Playa,
        Montaña, Cascada, Cueva, Glaciar, Arcoíris, Eclipse, Terremoto, Huracán, Niebla, Otoño,
        Semilla
    `),
    trastos: words(`
        Aspiradora, Lavadora, Microondas, Tostadora, Plancha, Secador, Cepillo, Champú, Toalla,
        Almohada, Colchón, Sofá, Manta, Alfombra, Lámpara, Enchufe, Mando, Cargador, Auriculares,
        Altavoz, Pantalla, Teclado, Ratón, Impresora, Calculadora, Bolígrafo, Goma, Tijeras,
        Pegamento, Grapadora, Mochila, Maleta, Cartera, Monedero, Gafas, Pendiente, Anillo, Corbata,
        Bufanda, Guante, Calcetín, Zapatilla, Pijama, Bikini, Cremallera, Botón, Aguja, Tornillo,
        Taladro, Cinta, Escoba, Fregona, Cubo, Basura, Percha, Buzón, Felpudo, Termómetro, Tirita,
        Muleta, Prismáticos, Abanico, Sombrilla, Mechero, Cerradura
    `),
    lugares: words(`
        Aeropuerto, Hospital, Biblioteca, Museo, Cárcel, Colegio, Supermercado, Gasolinera, Peluquería,
        Gimnasio, Piscina, Estadio, Circo, Casino, Discoteca, Teatro, Zoo, Acuario, Cementerio,
        Iglesia, Hotel, Camping, Faro, Puerto, Granja, Molino, Rascacielos, Ático, Sótano, Pasillo,
        Garaje, Terraza, Oficina, Fábrica, Farmacia, Panadería, Mercadillo, Parque de atracciones,
        Autopista, Rotonda, Frontera, Metro, Submarino, Helicóptero, Ambulancia, Taxi, Tranvía,
        Crucero, Velero, Bicicleta, Patinete, Camión, Caravana, París, Roma, Venecia, Egipto, Japón,
        México, Australia, Benidorm, Antártida, Hollywood, Atlántida, Universo
    `),
    gente: words(`
        Astronauta, Bombero, Cartero, Dentista, Detective, Camarero, Cocinero, Carnicero, Fontanero,
        Electricista, Arquitecto, Juez, Abogado, Policía, Ladrón, Soldado, Marinero, Buceador,
        Torero, Árbitro, Portero, Entrenador, Bailarina, Pianista, Mago, Ventrílocuo, Socorrista,
        Paparazzi, Profesor, Alcalde, Rey, Princesa, Caballero, Vikingo, Faraón, Gladiador,
        Samurái, Ninja, Vaquero, Superhéroe, Villano, Extraterrestre, Hada, Duende, Ogro, Sherlock
        Holmes, Drácula, Don Quijote, Cleopatra, Robin Hood, Papá Noel, Caperucita, Cenicienta,
        Pinocho, Frankenstein, King Kong, Bebé, Abuela, Suegra, Gemelos, Vecino, Turista, Cuñado,
        Influencer, Becario
    `),
    planes: words(`
        Boda, Cumpleaños, Carnaval, Navidad, Nochevieja, Verbena, Concierto, Karaoke, Picnic, Siesta,
        Mudanza, Examen, Entrevista, Vacaciones, Lunes, Atasco, Resaca, Disfraz, Regalo, Tarta,
        Fuegos artificiales, Lotería, Ruleta, Póker, Ajedrez, Dominó, Parchís, Puzle, Videojuego,
        Escondite, Comba, Yoyó, Cometa, Columpio, Tobogán, Fútbol, Tenis, Golf, Boxeo, Kárate, Surf,
        Esquí, Escalada, Paracaídas, Maratón, Bolos, Billar, Dardos, Yoga, Flamenco, Tango, Guitarra,
        Tambor, Trompeta, Violín, Orquesta, Micrófono, Selfi, Meme, Contraseña, Telenovela, Anuncio,
        Palmas, Propina, Rebajas
    `),
    valientes: words(`
        Tiempo, Suerte, Celos, Envidia, Nostalgia, Vergüenza, Paciencia, Pereza, Miedo, Valor, Orgullo,
        Mentira, Verdad, Destino, Justicia, Libertad, Venganza, Traición, Amistad, Promesa, Rumor,
        Excusa, Capricho, Manía, Locura, Memoria, Olvido, Futuro, Infancia, Rutina, Aventura, Crisis,
        Éxito, Fracaso, Poder, Riqueza, Fama, Elegancia, Misterio, Sorpresa, Caos, Equilibrio,
        Gravedad, Velocidad, Energía, Infinito, Cero, Alergia, Insomnio, Hipnosis, Cosquillas, Estornudo,
        Bostezo, Escalofrío, Mareo, Pesadilla, Superstición, Horóscopo, Karma, Milagro, Utopía,
        Democracia, Impuestos, Burocracia, Indirecta
    `),
    adultos: words(`
        Ligue, Cita a ciegas, Flechazo, Exnovio, Amante, Luna de miel, Despedida de soltera, Beso,
        Mordisco, Chupetón, Lencería, Liguero, Corsé, Tanga, Tacones, Esposas, Antifaz, Látigo, Cuero,
        Jacuzzi, Masaje, Motel, Striptease, Nudista, Poliamor, Infidelidad, Divorcio,
        Seducción, Piropo, Afrodisíaco, Ostras, Chupito, Tequila, After, Trío, Preservativo,
        Kamasutra, Juguete, Gemido, Vibrador, Desnudo, Tatuaje, Perfume, Bigote, Escote, Calentón,
        Nata, Sábanas, Celibato
    `),
};

export const pistaUnicaContent: GameContent<string> = {
    packs: PACKS,
    idOf: normalize,
    // The longest game without a change of word.
    minItems: 13,
    custom: {
        placeholder: 'La furgoneta de Paco',
        help: 'Una palabra por línea. Valen nombres cortos y bromas de la casa.',
        maxItems: 200,
        parseLine: parseWord,
    },
};
