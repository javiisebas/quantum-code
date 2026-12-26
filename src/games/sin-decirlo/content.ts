import type { GameContent } from '../types';

export interface Card {
    word: string;
    /** From the most obvious to the least: a table that plays with 3 gets the first 3. */
    forbidden: string[];
}

export const MAX_WORD_LENGTH = 24;
export const MAX_FORBIDDEN = 5;

const same = (a: string, b: string): boolean => a.toLowerCase() === b.toLowerCase();

/** One card per line, `palabra: prohibida, prohibida…`: the same way the host writes their own. */
export const parseCard = (line: string): Card | null => {
    const colon = line.indexOf(':');
    if (colon < 0) return null;
    const word = line.slice(0, colon).trim();
    const forbidden = line
        .slice(colon + 1)
        .split(',')
        .map((entry) => entry.trim())
        .filter((entry) => entry.length > 0);
    if (!word || forbidden.length === 0 || forbidden.length > MAX_FORBIDDEN) return null;
    if ([word, ...forbidden].some((text) => text.length > MAX_WORD_LENGTH)) return null;
    const repeated = forbidden.some(
        (entry, index) =>
            same(entry, word) || forbidden.findIndex((other) => same(other, entry)) !== index,
    );
    return repeated ? null : { word, forbidden };
};

/** A line of ours that cannot be read is a typo, and the tests load every deck. */
const deck = (lines: string): Card[] =>
    lines
        .trim()
        .split('\n')
        .map((line) => {
            const card = parseCard(line);
            if (!card) throw new Error(`Unreadable card: ${line.trim()}`);
            return card;
        });

/**
 * Las cartas, por temas. Una vale si toda la mesa conoce la palabra y si las prohibidas son lo
 * primero que se te viene a la boca: con esas cinco fuera, hay que dar un rodeo, y ahí está la risa.
 * Español de España. Las claves son los `packs` del manifiesto.
 */
const PACKS: Record<string, Card[]> = {
    clasicos: deck(`
        Paraguas: lluvia, mojarse, abrir, varillas, tormenta
        Siesta: dormir, comer, sofá, tarde, descansar
        Semáforo: rojo, verde, coche, cruzar, luz
        Ascensor: subir, bajar, piso, botón, escalera
        Vampiro: sangre, Drácula, colmillos, ajo, murciélago
        Pirata: barco, tesoro, parche, loro, mar
        Payaso: circo, nariz, reír, peluca, globos
        Fantasma: sábana, muerto, miedo, castillo, invisible
        Astronauta: espacio, Luna, cohete, traje, planeta
        Bombero: fuego, manguera, camión, apagar, escalera
        Cumpleaños: tarta, velas, soplar, regalo, fiesta
        Navidad: diciembre, Papá Noel, regalos, árbol, familia
        Reyes Magos: Melchor, camellos, regalos, Oriente, enero
        Lotería: números, premio, Navidad, suerte, décimo
        Boda: novios, casarse, anillo, iglesia, vestido
        Tatuaje: piel, tinta, aguja, dibujo, brazo
        Bostezo: boca, sueño, abrir, cansado, aburrido
        Estornudo: nariz, Jesús, resfriado, alergia, pañuelo
        Hipo: susto, respirar, beber, agua, ruido
        Cosquillas: reír, tocar, pies, axila, dedos
        Ronquido: dormir, noche, ruido, nariz, cama
        Resaca: alcohol, beber, cabeza, fiesta, domingo
        Zombi: muerto, cerebro, comer, tumba, andar
        Robot: máquina, metal, humano, programar, futuro
        Dragón: fuego, alas, princesa, volar, escupir
        Sirena: pez, cola, mar, mujer, cantar
        Momia: Egipto, vendas, pirámide, faraón, muerto
        Bruja: escoba, magia, caldero, verruga, gato
        Espejo: reflejo, mirarse, cristal, baño, cara
        Llave: puerta, abrir, cerradura, casa, cerrar
        Reloj: hora, muñeca, tiempo, agujas, minutos
        Sombra: sol, oscuro, árbol, luz, seguir
        Arcoíris: colores, lluvia, sol, cielo, siete
        Volcán: lava, erupción, montaña, fuego, La Palma
        Terremoto: temblar, tierra, escala, suelo, edificios
        Iceberg: hielo, Titanic, frío, flotar, punta
        Secreto: contar, callar, saber, nadie, guardar
        Mentira: verdad, Pinocho, engañar, nariz, decir
        Chiste: gracia, reír, contar, broma, humor
        Abrazo: fuerte, apretar, cariño, querer, cuerpo
        Beso: labios, boca, amor, mejilla, pareja
        Pesadilla: sueño, dormir, miedo, despertar, mala
        Superstición: gato negro, suerte, martes, creer, escalera
        Trece: número, doce, martes, mala suerte, catorce
        Escondite: contar, buscar, juego, encontrar, niños
        Comba: saltar, cuerda, niños, patio, recreo
        Tobogán: parque, bajar, deslizar, niños, columpio
        Columpio: parque, balancear, niños, empujar, cadenas
        Cometa: volar, viento, hilo, playa, estrella
        Yoyó: cuerda, subir, bajar, dedo, juguete
        Ajedrez: rey, tablero, jaque, fichas, caballo
        Parchís: dado, fichas, comer, veinte, casilla
        Trabalenguas: decir, rápido, tigres, equivocarse, palabras
        Pañuelo: mocos, nariz, llorar, papel, tela
        Gafas: ver, ojos, cristales, miope, sol
        Muleta: pierna, rota, apoyarse, andar, torero
        Escayola: hueso, roto, brazo, firmar, yeso
        Dentista: dientes, muela, boca, caries, dolor
        Peluquería: pelo, cortar, tijeras, tinte, secador
        Mudanza: cajas, casa, muebles, furgoneta, cambiar
        Atasco: coches, tráfico, carretera, parado, hora punta
        Huella: dedo, pie, policía, arena, pisar
        Detective: Sherlock, lupa, crimen, investigar, pistas
        Ladrón: robar, policía, banco, máscara, cárcel
        Náufrago: isla, barco, mar, solo, Tom Hanks
        Paracaídas: saltar, avión, altura, abrir, cielo
        Globo: aire, explotar, inflar, helio, fiesta
        Confeti: papel, fiesta, colores, tirar, trocitos
        Karaoke: cantar, micrófono, canción, letra, pantalla
        Disfraz: carnaval, ropa, Halloween, vestirse, fiesta
        Empate: ganar, iguales, partido, puntos, resultado
        Eco: repetir, voz, montaña, gritar, sonido
    `),
    comida: deck(`
        Paella: arroz, Valencia, marisco, domingo, azafrán
        Tortilla de patatas: huevo, cebolla, sartén, freír, cuajada
        Croqueta: bechamel, jamón, freír, abuela, rebozar
        Gazpacho: tomate, frío, verano, Andalucía, sopa
        Churros: chocolate, desayuno, porras, freír, azúcar
        Jamón: cerdo, ibérico, cortar, pata, bellota
        Polvorón: Navidad, seco, boca, almendra, mantecado
        Turrón: Navidad, almendra, Alicante, duro, Jijona
        Roscón: Reyes, sorpresa, nata, haba, enero
        Torrija: Semana Santa, pan, leche, canela, freír
        Bocadillo: pan, jamón, comer, recreo, barra
        Pizza: Italia, queso, masa, horno, redonda
        Sushi: Japón, arroz, pescado, crudo, palillos
        Hamburguesa: carne, pan, patatas, McDonald's, queso
        Kebab: carne, turco, noche, salsa, pan
        Helado: frío, cucurucho, verano, bola, tarrina
        Chicle: masticar, pompa, menta, pegar, boca
        Palomitas: cine, maíz, microondas, saltar, sal
        Aceituna: olivo, hueso, anchoa, aperitivo, verde
        Ajo: vampiro, aliento, cabeza, diente, cebolla
        Cebolla: llorar, cortar, capas, ajo, tortilla
        Aguacate: guacamole, verde, tostada, hueso, México
        Sandía: verano, roja, pepitas, melón, agua
        Plátano: amarillo, mono, Canarias, pelar, fruta
        Limón: amarillo, ácido, exprimir, mojito, naranja
        Fresa: roja, nata, fruta, Huelva, pepitas
        Coco: isla, palmera, blanco, agua, cáscara
        Picante: boca, chile, México, quemar, salsa
        Mayonesa: huevo, salsa, aceite, ensaladilla, blanca
        Ketchup: tomate, patatas, salsa, rojo, mostaza
        Miel: abeja, dulce, Winnie, osos, colmena
        Queso: leche, ratón, agujeros, vaca, manchego
        Yogur: nevera, cuchara, natural, griego, postre
        Huevo frito: gallina, sartén, yema, patatas, puntilla
        Espaguetis: pasta, Italia, tenedor, largos, tomate
        Lentejas: cuchara, legumbre, chorizo, hierro, guiso
        Cocido: garbanzos, sopa, Madrid, invierno, carne
        Pulpo: Galicia, tentáculos, ocho, patas, pimentón
        Gamba: marisco, cabeza, pelar, plancha, mar
        Caracol: concha, lento, baba, casa, lluvia
        Café: despertar, taza, leche, cortado, mañana
        Horchata: Valencia, chufa, fartón, blanca, verano
        Sangría: vino, fruta, turistas, jarra, verano
        Cerveza: caña, bar, beber, rubia, espuma
        Vino: uvas, tinto, copa, botella, Rioja
        Tapa: bar, caña, gratis, pincho, pequeña
        Buffet: hotel, plato, libre, repetir, comer
        Tupper: madre, comida, plástico, nevera, tapa
        Dieta: adelgazar, comer, peso, enero, lunes
        Sobremesa: comer, copa, café, hablar, después
        Magdalena: desayuno, bizcocho, horno, molde, mojar
        Tostada: pan, desayuno, mantequilla, aceite, quemar
    `),
    casa: deck(`
        Lavadora: ropa, limpiar, centrifugar, detergente, tambor
        Nevera: frío, comida, cocina, imanes, congelador
        Microondas: calentar, cocina, minutos, plato, girar
        Aspiradora: polvo, suelo, ruido, limpiar, robot
        Fregona: suelo, cubo, agua, limpiar, palo
        Escoba: barrer, bruja, suelo, recogedor, palo
        Plancha: arrugas, ropa, camisa, vapor, caliente
        Sofá: sentarse, salón, tele, tumbarse, cojines
        Colchón: cama, dormir, muelles, almohada, viscoelástica
        Almohada: cabeza, cama, dormir, plumas, funda
        Edredón: cama, invierno, plumas, tapar, frío
        Despertador: sonar, mañana, hora, alarma, levantarse
        Mando a distancia: tele, botones, canal, pilas, sofá
        Enchufe: electricidad, pared, cable, corriente, cargar
        Bombilla: luz, lámpara, idea, Edison, fundirse
        Persiana: ventana, luz, subir, bajar, dormir
        Cortina: ventana, tela, ducha, luz, colgar
        Ducha: agua, lavarse, jabón, bañera, baño
        Váter: baño, sentarse, cisterna, papel, cadena
        Papel higiénico: váter, culo, rollo, limpiar, baño
        Toalla: secar, playa, ducha, agua, baño
        Cepillo de dientes: boca, pasta, lavar, noche, eléctrico
        Champú: pelo, lavar, ducha, bote, caspa
        Tijeras: cortar, papel, piedra, filo, pelo
        Martillo: clavo, golpear, Thor, herramienta, dedo
        Destornillador: tornillo, girar, herramienta, estrella, IKEA
        Taladro: agujero, pared, vecino, ruido, broca
        Celo: pegar, transparente, papel, rollo, regalo
        Grapadora: papel, unir, oficina, metal, folios
        Boli: escribir, tinta, azul, Bic, lápiz
        Mochila: espalda, colegio, llevar, libros, viaje
        Cartera: dinero, bolsillo, tarjetas, DNI, billetes
        Mechero: fuego, encender, cigarro, gas, llama
        Vela: cera, luz, apagar, soplar, mecha
        Cenicero: tabaco, colilla, fumar, apagar, mesa
        Percha: ropa, armario, colgar, gancho, camisa
        Calcetín: pie, zapato, pareja, perder, tomate
        Zapatillas: pies, casa, deporte, correr, cordones
        Pijama: dormir, noche, cama, ropa, rayas
        Bufanda: cuello, frío, invierno, lana, fútbol
        Corbata: cuello, nudo, traje, camisa, boda
        Bikini: playa, bañador, piezas, mujer, verano
        Tanga: ropa interior, hilo, culo, bragas, playa
        Cremallera: pantalón, subir, bragueta, dientes, abrochar
        Ventilador: aire, aspas, calor, girar, verano
        Brasero: mesa camilla, calor, pies, abuela, invierno
        Felpudo: puerta, pies, entrada, limpiar, bienvenido
        Telefonillo: portal, abrir, llamar, cartero, piso
        Basura: tirar, bolsa, contenedor, oler, bajar
        Alfombra: suelo, volar, Aladdín, pisar, salón
        Planta: regar, maceta, tierra, verde, hojas
    `),
    mundo: deck(`
        Playa: arena, mar, sol, toalla, verano
        Desierto: arena, calor, camello, Sáhara, agua
        Pirámide: Egipto, triángulo, faraón, desierto, tumba
        Torre Eiffel: París, Francia, hierro, alta, monumento
        Estatua de la Libertad: Nueva York, antorcha, corona, verde, isla
        Sagrada Familia: Barcelona, Gaudí, iglesia, acabar, torres
        Benidorm: rascacielos, playa, jubilados, Alicante, verano
        Camino de Santiago: andar, Galicia, concha, peregrino, mochila
        Sanfermines: toros, Pamplona, correr, julio, pañuelo
        Las Fallas: Valencia, quemar, petardos, marzo, muñecos
        Feria de Abril: Sevilla, caseta, rebujito, flamenca, albero
        Australia: canguro, koala, lejos, Sídney, isla
        Japón: sushi, Tokio, samurái, Asia, manga
        Italia: pizza, Roma, bota, pasta, Venecia
        Portugal: Lisboa, toallas, bacalao, vecino, fado
        Polo Norte: frío, hielo, Papá Noel, oso, arriba
        Aeropuerto: avión, maletas, volar, vuelo, embarcar
        Maleta: viaje, ropa, ruedas, hacer, avión
        Pasaporte: viajar, país, frontera, foto, DNI
        Crucero: barco, vacaciones, mar, camarote, puerto
        Camping: tienda, dormir, montaña, saco, caravana
        Autobús: conductor, parada, transporte, ciudad, asientos
        Metro: tren, subterráneo, estación, línea, ciudad
        Bicicleta: pedales, ruedas, manillar, montar, Tour
        Helicóptero: volar, piloto, aspas, avión, rescate
        Submarino: agua, barco, amarillo, periscopio, hundirse
        Autostop: dedo, coche, carretera, recoger, gratis
        Gasolinera: coche, llenar, combustible, diésel, depósito
        Peaje: autopista, pagar, coche, barrera, ticket
        Rotonda: coche, girar, vueltas, ceder, redonda
        Pingüino: frío, blanco, negro, hielo, pájaro
        Jirafa: cuello, largo, África, alta, manchas
        Elefante: trompa, grande, memoria, orejas, gris
        Canguro: saltar, Australia, bolsa, boxeo, niños
        Camaleón: color, cambiar, lengua, ojos, reptil
        Pavo real: plumas, cola, abanico, colores, ave
        Gallina: huevo, plumas, granja, cobarde, caldo
        Vaca: leche, muu, manchas, granja, ternera
        Mosquito: picar, sangre, verano, zumbido, noche
        Cucaracha: insecto, asco, pisar, cocina, negra
        Araña: tela, patas, ocho, Spiderman, bicho
        Medusa: picar, mar, gelatina, playa, tentáculos
        Tiburón: aleta, dientes, mar, película, morder
        Delfín: mar, listo, saltar, Flipper, mamífero
        Perro: ladrar, pasear, mascota, hueso, amigo
        Gato: miau, uñas, siete vidas, mascota, bigotes
        Hámster: rueda, jaula, roedor, mascota, girar
        Erizo: pinchos, bola, animal, Sonic, púas
        Cactus: pincho, desierto, planta, agua, verde
        Luna: noche, llena, cielo, astronauta, lobo
        Niebla: ver, blanca, coche, Londres, humedad
        Nieve: blanca, frío, esquiar, copos, muñeco
    `),
    cultura: deck(`
        Harry Potter: mago, varita, Hogwarts, cicatriz, libro
        Batman: murciélago, Robin, superhéroe, Gotham, Joker
        Superman: volar, capa, kriptonita, superhéroe, ese
        Spiderman: araña, telas, Peter Parker, trepar, superhéroe
        Titanic: barco, hundirse, iceberg, DiCaprio, tabla
        Star Wars: Vader, láser, Yoda, espacio, fuerza
        Parque Jurásico: dinosaurio, isla, Spielberg, película, rex
        Shrek: ogro, verde, asno, pantano, Fiona
        El rey león: Simba, Mufasa, Disney, África, Hakuna Matata
        Frozen: Elsa, hielo, Disney, canción, Olaf
        Cenicienta: zapato, cristal, medianoche, madrastra, calabaza
        Pinocho: nariz, mentira, madera, Gepetto, muñeco
        Caperucita: lobo, abuela, roja, cesta, bosque
        Los tres cerditos: lobo, soplar, casa, ladrillo, paja
        James Bond: espía, 007, agente, coche, Martini
        Indiana Jones: látigo, sombrero, arqueólogo, serpientes, arca
        Rocky: boxeo, Stallone, escaleras, ring, Balboa
        Los Simpson: amarillos, Homer, Bart, dibujos, dónuts
        Pokémon: Pikachu, cazar, bola, Ash, cartas
        Super Mario: fontanero, seta, Luigi, princesa, bigote
        Tetris: piezas, caer, líneas, videojuego, encajar
        Don Quijote: Sancho, molinos, Cervantes, Mancha, Rocinante
        La Gioconda: Da Vinci, sonrisa, Louvre, cuadro, Mona Lisa
        Las meninas: Velázquez, Prado, cuadro, infanta, perro
        Guernica: Picasso, cuadro, guerra, bombardeo, toro
        Eurovisión: canción, países, votos, festival, Suecia
        Los Óscar: premio, cine, Hollywood, estatuilla, alfombra
        Telediario: noticias, periodista, presentador, tres, informar
        Telenovela: serie, amor, siesta, Colombia, capítulos
        Concurso: premio, tele, preguntas, presentador, ganar
        Spoiler: contar, final, serie, película, destripar
        Netflix: series, plataforma, pagar, maratón, contraseña
        Podcast: escuchar, hablar, episodio, radio, auriculares
        Selfi: foto, móvil, palo, posar, cara
        Influencer: Instagram, seguidores, famoso, publicidad, fotos
        Meme: internet, gracioso, foto, compartir, WhatsApp
        Emoji: cara, WhatsApp, amarillo, dibujo, mensaje
        Contraseña: clave, olvidar, entrar, secreta, letras
        Wifi: internet, conexión, contraseña, router, casa
        Guitarra: cuerdas, tocar, instrumento, flamenco, púa
        Batería: tambor, golpear, música, móvil, cargar
        Flauta: soplar, colegio, agujeros, instrumento, Hamelín
        Flamenco: bailar, guitarra, Andalucía, pájaro, rosa
        Reguetón: perreo, música, Bad Bunny, latino, bailar
        Ópera: cantar, soprano, teatro, italiano, Pavarotti
        Fútbol: balón, gol, portería, once, deporte
        Penalti: gol, portero, falta, área, once
        Árbitro: pitar, tarjeta, partido, silbato, insultar
        Baloncesto: canasta, botar, altos, Gasol, NBA
        Tenis: raqueta, Nadal, red, pelota, pista
        Pádel: raqueta, pared, pista, pala, cuñado
        Olimpiadas: medalla, cuatro años, aros, antorcha, deporte
    `),
    gente: deck(`
        Suegra: madre, pareja, marido, yerno, nuera
        Cuñado: hermana, marido, sabelotodo, familia, Navidad
        Abuela: madre, nietos, croquetas, mayor, canas
        Gemelos: iguales, hermanos, dos, parto, pierna
        Vecino: piso, al lado, ruido, edificio, sal
        Junta de vecinos: comunidad, reunión, edificio, presidente, discutir
        Jefe: trabajo, mandar, empresa, despacho, sueldo
        Becario: prácticas, café, cobrar, empresa, joven
        Lunes: semana, domingo, martes, trabajo, odiar
        Puente: festivo, trabajar, río, días, cruzar
        Vacaciones: verano, trabajo, agosto, viaje, descanso
        Entrevista de trabajo: currículum, empleo, preguntas, contratar, nervios
        Hipoteca: banco, casa, pagar, años, préstamo
        Hacienda: impuestos, renta, somos todos, pagar, dinero
        Propina: camarero, dinero, dejar, restaurante, bote
        Rebajas: enero, tiendas, comprar, precio, ropa
        Cola: esperar, fila, gente, perro, refresco
        Gimnasio: pesas, enero, músculos, apuntarse, deporte
        Agujetas: deporte, dolor, músculos, azúcar, gimnasio
        Yoga: postura, estirar, relajar, esterilla, respirar
        Maratón: correr, kilómetros, series, carrera, cansado
        Despedida de soltero: boda, amigos, fiesta, novio, disfraz
        Divorcio: separarse, casados, matrimonio, abogado, papeles
        Celos: pareja, envidia, desconfiar, infiel, amor
        Primera cita: conocer, cenar, Tinder, nervios, pareja
        Ex: novio, dejar, antes, pareja, volver
        Amigo invisible: regalo, Navidad, papelito, sorteo, secreto
        Botellón: beber, calle, jóvenes, bolsas, hielo
        Discoteca: bailar, noche, música, portero, copas
        Verbena: pueblo, orquesta, fiesta, bailar, verano
        Paquito el Chocolatero: pasodoble, verbena, boda, bailar, orquesta
        Brindis: copa, chinchín, levantar, salud, cava
        Nochevieja: uvas, campanadas, diciembre, año, doce
        Examen: estudiar, nota, colegio, aprobar, preguntas
        Chuleta: copiar, examen, cerdo, carne, esconder
        Recreo: colegio, patio, jugar, bocadillo, clase
        Excursión: autobús, colegio, campo, bocadillo, profesor
        Pellas: clase, faltar, instituto, saltarse, escaparse
        Médico: enfermo, hospital, bata, receta, paciente
        Farmacia: medicinas, cruz, verde, receta, comprar
        Cartero: sobre, buzón, moto, perro, Correos
        Taxista: coche, conducir, cliente, ciudad, llevar
        Camarero: bar, bandeja, mesa, servir, propina
        Mago: conejo, chistera, truco, cartas, varita
        Político: votar, elecciones, mentir, partido, Congreso
        Turista: viajar, cámara, chanclas, calcetines, extranjero
        Pijo: dinero, marca, polo, jersey, Cayetano
        Tacaño: dinero, gastar, rata, pagar, invitar
        Cotilla: vecina, contar, enterarse, vida, mirilla
        Llorar: lágrimas, triste, ojos, bebé, cebolla
        Susto: miedo, bu, corazón, gritar, hipo
        Piropo: guapa, decir, bonito, obra, ligar
    `),
    adultos: deck(`
        Condón: sexo, protección, látex, preservativo, embarazo
        Orgasmo: sexo, placer, fingir, final, gemir
        Striptease: desnudarse, ropa, bailar, barra, billetes
        Lencería: ropa interior, encaje, sexy, sujetador, mujer
        Kamasutra: posturas, libro, sexo, India, cama
        Preliminares: antes, sexo, besos, calentar, caricias
        Rollo de una noche: sexo, desconocido, ligar, repetir, mañana
        Tinder: ligar, aplicación, deslizar, cita, match
        Vibrador: pilas, juguete, sexo, placer, mesilla
        Esposas: policía, manos, muñecas, cama, detener
        Afrodisíaco: ostras, deseo, comida, sexo, chocolate
        Playa nudista: desnudo, bañador, ropa, arena, mirar
        Chupetón: cuello, marca, succionar, moratón, beso
        Infidelidad: cuernos, pareja, engañar, amante, tercero
        Amante: casado, secreto, infiel, pareja, armario
        Luna de miel: boda, viaje, novios, casados, hotel
        Beso con lengua: boca, francés, saliva, morreo, labios
        Sujetador: pecho, tetas, tirantes, copa, desabrochar
        Calzoncillos: ropa interior, hombre, slip, bóxer, bragas
        Satisfyer: juguete, succionar, mujer, regalo, placer
        Aceite corporal: masaje, piel, resbalar, untar, oler
        Sexo telefónico: llamar, línea, voz, caliente, 902
        Trío: tres, cama, pareja, sexo, dos
        Punto G: encontrar, placer, mujer, letra, buscar
        Motel: carretera, hotel, habitación, amantes, horas
        Gatillazo: hombre, fallar, cama, subir, viagra
        Viagra: pastilla, azul, hombre, erección, abuelo
        Ligar: discoteca, conquistar, bar, tontear, número
        Strip póker: cartas, ropa, perder, desnudarse, apostar
        Paseo de la vergüenza: casa, mañana, ropa, volver, noche
    `),
};

export const sinDecirloContent: GameContent<Card> = {
    packs: PACKS,
    idOf: ({ word }) => word.toLowerCase(),
    // One long turn of a quick team, with nothing repeated in it.
    minItems: 30,
    custom: {
        placeholder: 'Paella: arroz, Valencia, marisco',
        help: 'Una carta por línea: la palabra, dos puntos y hasta cinco prohibidas separadas por comas.',
        maxItems: 200,
        parseLine: parseCard,
    },
};
