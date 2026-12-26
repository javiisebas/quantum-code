import type { GameContent } from '../types';
import { BOARD_SIZE, fold, isTopic, type Topic } from './topic';

const topic = (theme: string, words: string): Topic => ({ theme, words: words.split(', ') });

// Words are read in a quarter of a phone's width: short, and recognisable by the whole table.
const PACKS: Record<string, Topic[]> = {
    esenciales: [
        topic(
            'Animales',
            'Perro, Gato, León, Oso, Elefante, Jirafa, Mono, Caballo, Vaca, Cerdo, Oveja, Conejo, Zorro, Rana, Loro, Ardilla',
        ),
        topic(
            'Animales marinos',
            'Tiburón, Delfín, Ballena, Pulpo, Cangrejo, Medusa, Foca, Tortuga, Gamba, Mejillón, Sardina, Caballito, Raya, Pez globo, Erizo, Coral',
        ),
        topic(
            'Bichos',
            'Mosca, Mosquito, Abeja, Hormiga, Araña, Mariposa, Cucaracha, Pulga, Grillo, Libélula, Caracol, Mariquita, Gusano, Garrapata, Piojo, Escorpión',
        ),
        topic(
            'Pájaros y compañía',
            'Paloma, Gaviota, Búho, Águila, Pingüino, Gallina, Pato, Cisne, Loro, Cigüeña, Avestruz, Flamenco, Cuervo, Pavo, Canario, Colibrí',
        ),
        topic(
            'Frutas',
            'Manzana, Plátano, Naranja, Pera, Uva, Fresa, Sandía, Melón, Kiwi, Piña, Mango, Cereza, Coco, Higo, Limón, Granada',
        ),
        topic(
            'De la huerta',
            'Tomate, Lechuga, Zanahoria, Cebolla, Pimiento, Calabacín, Berenjena, Brócoli, Espinaca, Patata, Pepino, Ajo, Calabaza, Guisante, Alcachofa, Seta',
        ),
        topic(
            'Deportes',
            'Fútbol, Baloncesto, Tenis, Natación, Ciclismo, Boxeo, Golf, Rugby, Judo, Esgrima, Atletismo, Esquí, Surf, Pádel, Béisbol, Escalada',
        ),
        topic(
            'Profesiones',
            'Médico, Profesor, Bombero, Policía, Cocinero, Abogado, Dentista, Fontanero, Cartero, Peluquero, Camarero, Astronauta, Piloto, Panadero, Jardinero, Payaso',
        ),
        topic(
            'Instrumentos',
            'Guitarra, Piano, Violín, Batería, Flauta, Trompeta, Saxofón, Gaita, Arpa, Acordeón, Triángulo, Armónica, Ukelele, Órgano, Castañuelas, Pandereta',
        ),
        topic(
            'Partes del cuerpo',
            'Cabeza, Pelo, Pierna, Mano, Pie, Nariz, Boca, Oreja, Ojo, Rodilla, Codo, Ombligo, Cuello, Espalda, Lengua, Culo',
        ),
        topic(
            'Colores',
            'Rojo, Azul, Verde, Amarillo, Naranja, Morado, Rosa, Negro, Blanco, Gris, Marrón, Turquesa, Beige, Dorado, Plateado, Granate',
        ),
        topic(
            'Ropa y complementos',
            'Camiseta, Pantalón, Vestido, Falda, Pijama, Jersey, Abrigo, Corbata, Calcetines, Zapatos, Bufanda, Gorro, Bañador, Chándal, Cinturón, Guantes',
        ),
        topic(
            'Transporte',
            'Coche, Bicicleta, Moto, Autobús, Tren, Avión, Barco, Metro, Patines, Taxi, Patinete, Camión, Submarino, Tractor, Globo, Cohete',
        ),
        topic(
            'Emociones',
            'Alegría, Tristeza, Miedo, Rabia, Sorpresa, Asco, Amor, Envidia, Orgullo, Vergüenza, Nervios, Calma, Nostalgia, Pereza, Culpa, Celos',
        ),
        topic(
            'El tiempo que hace',
            'Lluvia, Nieve, Sol, Viento, Tormenta, Niebla, Granizo, Arcoíris, Rayo, Ola de calor, Helada, Calima, Huracán, Nube, Rocío, Sequía',
        ),
        topic(
            'El espacio',
            'Sol, Luna, Tierra, Marte, Júpiter, Saturno, Plutón, Cometa, Estrella, Agujero negro, Galaxia, Asteroide, Cohete, Satélite, Marciano, Telescopio',
        ),
        topic(
            'Flores y plantas',
            'Rosa, Tulipán, Girasol, Margarita, Clavel, Orquídea, Cactus, Amapola, Lavanda, Jazmín, Hiedra, Trébol, Helecho, Bonsái, Romero, Ortiga',
        ),
        topic(
            'Juegos de mesa',
            'Parchís, Monopoly, Ajedrez, Damas, La oca, Trivial, Cluedo, Risk, Jenga, Dominó, Uno, Catan, Pictionary, Twister, Tabú, Bingo',
        ),
        topic(
            'Juegos de patio',
            'Escondite, Pillapilla, Comba, Rayuela, Canicas, Peonza, Goma, Chapas, Gallinita, Pañuelo, Cromos, Balón, Yoyó, Tres en raya, Sillas, Escoba',
        ),
        topic(
            'Hobbies',
            'Leer, Cocinar, Pintar, Bailar, Pescar, Punto, Jardinería, Fotografía, Senderismo, Puzles, Yoga, Karaoke, Cerámica, Coleccionar, Meditar, Dormir',
        ),
    ],
    dia_a_dia: [
        topic(
            'En la cocina',
            'Sartén, Cuchillo, Tenedor, Cuchara, Plato, Vaso, Olla, Horno, Nevera, Microondas, Batidora, Abrelatas, Fregadero, Colador, Delantal, Tostadora',
        ),
        topic(
            'En el baño',
            'Toalla, Jabón, Champú, Espejo, Ducha, Bañera, Váter, Escobilla, Dentífrico, Peine, Secador, Papel, Bidé, Esponja, Grifo, Báscula',
        ),
        topic(
            'En el salón',
            'Sofá, Tele, Mando, Manta, Cojín, Lámpara, Alfombra, Cuadro, Cortina, Estantería, Reloj, Planta, Chimenea, Router, Enchufe, Mesa',
        ),
        topic(
            'En el dormitorio',
            'Cama, Almohada, Sábana, Colchón, Edredón, Armario, Percha, Mesilla, Despertador, Pijama, Zapatillas, Persiana, Cajón, Espejo, Peluche, Cargador',
        ),
        topic(
            'En el súper',
            'Carro, Cesta, Cajera, Pasillo, Leche, Pan, Huevos, Oferta, Ticket, Bolsa, Báscula, Congelados, Frutería, Cola, Lista, Pescadería',
        ),
        topic(
            'En el cole',
            'Pizarra, Tiza, Libreta, Lápiz, Goma, Mochila, Pupitre, Recreo, Profe, Examen, Regla, Compás, Estuche, Deberes, Timbre, Castigo',
        ),
        topic(
            'En la oficina',
            'Ordenador, Silla, Jefa, Impresora, Grapadora, Reunión, Teléfono, Becario, Contraseña, Post-it, Café, Nómina, Ratón, Correo, Carpeta, Ascensor',
        ),
        topic(
            'En el gimnasio',
            'Mancuerna, Cinta, Monitor, Bicicleta, Esterilla, Banco, Barra, Comba, Toalla, Batido, Agujetas, Sentadilla, Flexión, Zumba, Espejo, Taquilla',
        ),
        topic(
            'En el hospital',
            'Camilla, Jeringuilla, Enfermera, Cirujano, Bata, Muletas, Venda, Radiografía, Ambulancia, Escayola, Suero, Quirófano, Mascarilla, Urgencias, Visita, Bisturí',
        ),
        topic(
            'Herramientas',
            'Martillo, Tijeras, Llave, Sierra, Taladro, Alicates, Clavo, Tornillo, Nivel, Metro, Hacha, Escalera, Brocha, Pala, Lija, Cinta',
        ),
        topic(
            'En el coche',
            'Volante, Freno, Embrague, Claxon, Matrícula, Rueda, Maletero, Cinturón, Espejo, Radio, Airbag, Motor, Guantera, Faros, Navegador, Gasolina',
        ),
        topic(
            'En el bolso',
            'Llaves, Cartera, Móvil, Pañuelos, Pintalabios, Gafas, Chicle, Tique viejo, Bolígrafo, Cargador, Auriculares, Paraguas, Colonia, Monedas, Tirita, Migas',
        ),
        topic(
            'En la peluquería',
            'Tijeras, Tinte, Flequillo, Secador, Espejo, Champú, Laca, Mechas, Rulos, Revista, Cotilleo, Peine, Barba, Trenza, Calva, Propina',
        ),
        topic(
            'En la calle',
            'Semáforo, Farola, Banco, Papelera, Acera, Quiosco, Buzón, Fuente, Estatua, Paso de cebra, Charco, Paloma, Terraza, Obra, Baldosa, Grafiti',
        ),
        topic(
            'Tareas de casa',
            'Barrer, Fregar, Planchar, Tender, Aspirar, Cocinar, Sacar basura, Hacer la cama, Limpiar baño, Quitar polvo, Regar, Doblar ropa, Coser, Ordenar, Cristales, Compra',
        ),
        topic(
            'Dentro del móvil',
            'Cámara, Linterna, Alarma, Mapa, Batería, Calculadora, Mensajes, Galería, Calendario, Contactos, Brújula, Podómetro, Bloc de notas, Llamadas, Modo avión, Emojis',
        ),
        topic(
            'Cosas de bebés',
            'Pañal, Chupete, Biberón, Cuna, Carrito, Babero, Sonajero, Papilla, Nana, Gateo, Eructo, Potito, Peluche, Trona, Patuco, Rabieta',
        ),
        topic(
            'Papeleo',
            'DNI, Firma, Factura, Herencia, Alquiler, Multa, Pasaporte, Contrato, Cita previa, Sello, Fotocopia, Hacienda, Seguro, Hipoteca, Padrón, Ventanilla',
        ),
    ],
    comida: [
        topic(
            'De tapas',
            'Tortilla, Croqueta, Bravas, Aceituna, Jamón, Ensaladilla, Boquerón, Calamares, Pimientos, Gilda, Queso, Torrezno, Gambas, Morcilla, Empanadilla, Salmorejo',
        ),
        topic(
            'Comida rápida',
            'Hamburguesa, Pizza, Perrito, Kebab, Patatas, Nuggets, Burrito, Taco, Sándwich, Bocadillo, Alitas, Ketchup, Batido, Aros, Wrap, Nachos',
        ),
        topic(
            'Postres',
            'Tarta, Flan, Helado, Natillas, Brownie, Gofre, Churros, Tiramisú, Arroz leche, Torrija, Donut, Galleta, Yogur, Macedonia, Bizcocho, Crep',
        ),
        topic(
            'Para beber',
            'Agua, Cerveza, Vino, Café, Zumo, Refresco, Batido, Té, Chocolate, Limonada, Horchata, Sangría, Mojito, Sidra, Champán, Vermú',
        ),
        topic(
            'Platos de cuchara y más',
            'Paella, Cocido, Lentejas, Gazpacho, Fabada, Puchero, Macarrones, Canelones, Sopa, Albóndigas, Lasaña, Puré, Estofado, Migas, Pisto, Fideuá',
        ),
        topic(
            'Desayuno',
            'Tostada, Café, Zumo, Cereales, Magdalena, Mermelada, Mantequilla, Churros, Yogur, Cruasán, Huevos, Miel, Aguacate, Galletas, Leche, Tortitas',
        ),
        topic(
            'En la despensa',
            'Arroz, Sal, Azúcar, Aceite, Vinagre, Harina, Garbanzos, Atún, Miel, Pasta, Especias, Tomate frito, Galletas, Café, Vino, Pan rallado',
        ),
        topic(
            'Chucherías',
            'Chicle, Piruleta, Regaliz, Gominola, Palomitas, Pipas, Algodón, Caramelo, Bombón, Nube, Gusanitos, Chocolatina, Polo, Quicos, Turrón, Huevo Kinder',
        ),
        topic(
            'Cocinas del mundo',
            'Sushi, Ramen, Cuscús, Hummus, Curry, Ceviche, Guacamole, Falafel, Pizza, Goulash, Arepa, Kimchi, Musaka, Fondue, Tacos, Rollito',
        ),
        topic(
            'En un restaurante',
            'Carta, Camarero, Propina, Mantel, Reserva, Cuenta, Servilleta, Postre, Chef, Copa, Menú del día, Terraza, Palillos, Trona, Vino, Pan',
        ),
        topic(
            'Sabores de helado',
            'Vainilla, Chocolate, Fresa, Limón, Menta, Pistacho, Turrón, Nata, Café, Coco, Mango, Galleta, Pitufo, Avellana, Leche, Yogur',
        ),
        topic(
            'En una barbacoa',
            'Carbón, Chorizo, Chuleta, Pinzas, Humo, Delantal, Panceta, Mazorca, Ensalada, Cerveza, Cuñado, Mechero, Costillas, Alioli, Mosca, Parrilla',
        ),
    ],
    pantallas: [
        topic(
            'Películas',
            'Titanic, Avatar, Matrix, Gladiator, Frozen, Shrek, Coco, Up, Joker, Rocky, Alien, Tiburón, Grease, Cars, Amélie, Terminator',
        ),
        topic(
            'Más películas',
            'Star Wars, El padrino, Psicosis, Gremlins, Jumanji, Rambo, Casablanca, King Kong, Origen, Ghost, Barbie, Bambi, Parásitos, El exorcista, Torrente, Mamma Mia',
        ),
        topic(
            'Series',
            'Friends, Perdidos, Vikingos, Élite, Dark, Narcos, Sherlock, Bridgerton, Chernobyl, Euphoria, The Office, Aída, Lupin, Los Simpson, Merlí, Black Mirror',
        ),
        topic(
            'Disney y Pixar',
            'Nemo, Dumbo, Simba, Mulan, Aladdín, Cenicienta, Pinocho, Buzz, Elsa, Peter Pan, Moana, Bambi, Ariel, Wall-E, Rapunzel, Hércules',
        ),
        topic(
            'Superhéroes',
            'Superman, Batman, Spiderman, Hulk, Thor, Iron Man, Flash, Aquaman, Lobezno, Robin, Catwoman, Ant-Man, Deadpool, Superlópez, Groot, Supergirl',
        ),
        topic(
            'Malos de película',
            'Darth Vader, Joker, Voldemort, Drácula, Sauron, Cruella, Maléfica, Scar, Thanos, Garfio, Úrsula, Hannibal, Chucky, Freddy, Gollum, Loki',
        ),
        topic(
            'Videojuegos',
            'Mario, Zelda, Tetris, Minecraft, Fortnite, Pokémon, Sonic, Pac-Man, FIFA, Los Sims, Roblox, Doom, Street Fighter, Animal Crossing, Among Us, Candy Crush',
        ),
        topic(
            'Dibujos animados',
            'Bob Esponja, Doraemon, Shin-chan, Heidi, Pocoyó, Peppa Pig, Goku, Pitufos, Garfield, Snoopy, Mickey, Bugs Bunny, Tom y Jerry, Scooby-Doo, Popeye, Maya',
        ),
        topic(
            'Apps y redes',
            'Instagram, TikTok, WhatsApp, Facebook, YouTube, Spotify, Twitch, LinkedIn, Pinterest, Reddit, Telegram, Bizum, Tinder, Wallapop, Maps, Netflix',
        ),
        topic(
            'Géneros musicales',
            'Rock, Pop, Reguetón, Jazz, Flamenco, Ópera, Rap, Techno, Heavy, Salsa, Trap, Blues, Reggae, Bachata, Punk, Copla',
        ),
        topic(
            'Estrellas de la música',
            'Rosalía, Shakira, Beyoncé, Rihanna, Adele, Madonna, Bad Bunny, Aitana, Raphael, Bisbal, Elvis, Queen, ABBA, Mozart, Camarón, Estopa',
        ),
        topic(
            'En un concierto',
            'Escenario, Entrada, Pogo, Bis, Telonero, Micrófono, Batería, Pulsera, Mechero, Altavoz, Camiseta, Cola, Púa, Cerveza, Móvil en alto, Afonía',
        ),
        topic(
            'En el cine',
            'Palomitas, Butaca, Pantalla, Tráiler, Entrada, Gafas 3D, Acomodador, Oscuridad, Refresco, Créditos, Susurro, Última fila, Proyector, Cartelera, Spoiler, Estreno',
        ),
        topic(
            'Géneros de cine',
            'Terror, Comedia, Western, Musical, Romántica, Bélica, Animación, Suspense, Acción, Drama, Fantasía, Zombis, Espías, Cine mudo, Documental, Policíaca',
        ),
        topic(
            'La tele de siempre',
            'Telediario, Concurso, Anuncios, El tiempo, Reality, Teletienda, Culebrón, Tertulia, Uvas, Mando, Presentador, Lotería, Eurovisión, Audiencia, Aplauso, Zapping',
        ),
        topic(
            'Personajes de cuento',
            'Caperucita, Lobo, Pinocho, Aladino, Pulgarcito, Bruja, Ogro, Cenicienta, Hada, Dragón, Príncipe, Tres cerditos, Gigante, Sirenita, Patito feo, Rapunzel',
        ),
    ],
    mundo: [
        topic(
            'Países',
            'España, Francia, Italia, Alemania, Portugal, Japón, China, Brasil, México, Egipto, Canadá, India, Rusia, Argentina, Marruecos, Australia',
        ),
        topic(
            'Ciudades de España',
            'Madrid, Barcelona, Valencia, Sevilla, Bilbao, Málaga, Granada, Zaragoza, Toledo, Cádiz, Salamanca, Santander, Gijón, Pamplona, Benidorm, Santiago',
        ),
        topic(
            'Ciudades del mundo',
            'París, Londres, Roma, Nueva York, Tokio, Venecia, Berlín, Ámsterdam, La Habana, Dubái, Las Vegas, Atenas, Río, Moscú, Estambul, Lisboa',
        ),
        topic(
            'Monumentos',
            'Torre Eiffel, Coliseo, Alhambra, Big Ben, Taj Mahal, Pirámides, Partenón, Acueducto, Giralda, Kremlin, Machu Picchu, Stonehenge, Torre Pisa, Muralla, Mezquita, Atomium',
        ),
        topic(
            'En la playa',
            'Arena, Sombrilla, Toalla, Bañador, Ola, Chiringuito, Chanclas, Cubo, Palas, Flotador, Gaviota, Concha, Socorrista, Hamaca, Crema, Medusa',
        ),
        topic(
            'En la montaña',
            'Cumbre, Mochila, Botas, Cabra, Refugio, Mapa, Cantimplora, Nieve, Sendero, Río, Bastón, Niebla, Cueva, Eco, Pino, Teleférico',
        ),
        topic(
            'De camping',
            'Tienda, Saco, Linterna, Hoguera, Mosquito, Guitarra, Hamaca, Mochila, Hornillo, Piquetas, Caravana, Navaja, Esterilla, Oso, Estrellas, Ducha fría',
        ),
        topic(
            'En el aeropuerto',
            'Maleta, Pasaporte, Azafata, Piloto, Escáner, Retraso, Pista, Embarque, Duty free, Cinta, Aduana, Escala, Taxi, Pantalla, Ventanilla, Torre',
        ),
        topic(
            'En el hotel',
            'Recepción, Llave, Bufé, Piscina, Ascensor, Minibar, Toalla, Maleta, Botones, Propina, Albornoz, Wifi, Estrellas, Sábanas, Resaca, Pasillo',
        ),
        topic(
            'En el pueblo',
            'Plaza, Iglesia, Bar, Fuente, Abuela, Tractor, Gallo, Verbena, Huerto, Río, Campanas, Siesta, Pan, Alcalde, Burro, Cotilla',
        ),
        topic(
            'En un barco',
            'Ancla, Vela, Timón, Capitán, Marinero, Mareo, Proa, Chaleco, Polizón, Red, Remo, Faro, Tormenta, Camarote, Iceberg, Loro',
        ),
        topic(
            'Accidentes geográficos',
            'Isla, Volcán, Desierto, Río, Montaña, Playa, Lago, Cascada, Glaciar, Selva, Cueva, Acantilado, Valle, Océano, Pantano, Oasis',
        ),
        topic(
            'Edificios',
            'Castillo, Iglesia, Colegio, Hospital, Cárcel, Rascacielos, Faro, Museo, Estadio, Biblioteca, Iglú, Molino, Granja, Palacio, Garaje, Estación',
        ),
        topic(
            'Historia y personajes',
            'Cleopatra, Napoleón, Colón, Einstein, Dalí, Cervantes, Picasso, Frida Kahlo, Gandhi, Marie Curie, Da Vinci, Nerón, Tutankamón, Atila, El Cid, Magallanes',
        ),
        topic(
            'Épocas y civilizaciones',
            'Egipto, Roma, Grecia, Vikingos, Mayas, Prehistoria, Edad Media, Piratas, Far West, Samuráis, Aztecas, Los 80, Belle Époque, Guerra Fría, Futuro, Los 90',
        ),
    ],
    fiesta: [
        topic(
            'En una boda',
            'Novia, Novio, Anillo, Tarta, Ramo, Iglesia, Vestido, Cura, Suegra, Padrino, Brindis, Banquete, Baile, Velo, Arroz, Fotógrafo',
        ),
        topic(
            'Fiestas del año',
            'Carnaval, Halloween, Navidad, Nochevieja, Reyes, La Tomatina, Sanfermines, Feria, Fallas, San Juan, Semana Santa, El Rocío, Cumpleaños, San Valentín, Orgullo, Año Nuevo',
        ),
        topic(
            'Navidad',
            'Árbol, Belén, Turrón, Villancico, Regalo, Reno, Uvas, Lotería, Polvorón, Papá Noel, Camello, Carbón, Nieve, Cuñado, Roscón, Luces',
        ),
        topic(
            'En un cumpleaños',
            'Tarta, Velas, Globo, Regalo, Piñata, Deseo, Payaso, Canción, Confeti, Sorpresa, Invitación, Gorrito, Medias noches, Matasuegras, Foto, Tirón oreja',
        ),
        topic(
            'En la feria',
            'Noria, Tómbola, Algodón, Tiovivo, Coches choque, Churros, Peluche, Farolillo, Caseta, Escopeta, Traca, Tren bruja, Montaña rusa, Ficha, Rebujito, Manzana',
        ),
        topic(
            'En la discoteca',
            'DJ, Portero, Barra, Bola espejos, Ropero, Cubata, Reservado, Cola, Baño, Luces, Afterhour, Tacones, Selfi, Hielo, Reguetón, Taxi',
        ),
        topic(
            'Bailes',
            'Salsa, Bachata, Tango, Flamenco, Vals, Reguetón, Twerk, Ballet, Macarena, Rumba, Sevillanas, Breakdance, Chachachá, Pasodoble, Samba, Conga',
        ),
        topic(
            'Disfraces',
            'Pirata, Bruja, Vampiro, Payaso, Fantasma, Princesa, Vaquero, Momia, Monja, Romano, Hippie, Zombi, Superhéroe, Enfermera, Gorila, Astronauta',
        ),
        topic(
            'En el circo',
            'Payaso, Trapecio, Mago, Carpa, Malabarista, Domador, Acróbata, Cañón, Red, Zancos, Monociclo, Palomitas, Elefante, Forzudo, Taquilla, Tambor',
        ),
        topic(
            'Magia',
            'Varita, Chistera, Conejo, Baraja, Paloma, Capa, Ayudante, Truco, Hipnosis, Pañuelo, Humo, Cuerda, Moneda, Bola cristal, Sierra, Esposas',
        ),
        topic(
            'Verbena de verano',
            'Orquesta, Farolillos, Pasodoble, Fuegos, Bocadillo, Conga, Rifa, Abuelos, Sangría, Peña, Vaquilla, Pregón, Petardo, Abanico, Sillas, Amor verano',
        ),
        topic(
            'En un parque acuático',
            'Tobogán, Flotador, Cola, Socorrista, Chanclas, Olas, Chorro, Bañador, Pulsera, Helado, Cloro, Manguitos, Taquilla, Pies mojados, Caída, Gafas',
        ),
        topic(
            'Parque de atracciones',
            'Noria, Vértigo, Casa terror, Cola, Mapa, Mareo, Gritos, Mascota, Lanzadera, Foto cara, Troncos, Globo, Pase rápido, Laberinto, Autos choque, Palomitas',
        ),
    ],
    mala_idea: [
        topic(
            'Excusas para llegar tarde',
            'Atasco, Despertador, El perro, Gripe, Metro, Llaves, Abuela, Lluvia, Médico, Batería, Aparcar, Tripa, Fontanero, Me perdí, Cambio hora, El niño',
        ),
        topic(
            'Cosas que se pierden',
            'Llaves, Calcetín, Móvil, Paraguas, Mando, Paciencia, Vergüenza, Boli, Autobús, Maleta, Memoria, Gafas, Pelo, Apuesta, Cartera, Tiempo',
        ),
        topic(
            'Cosas que dan miedo',
            'Fantasma, Araña, Oscuridad, Payaso, Bruja, Dentista, Zombi, Alturas, Serpiente, Tormenta, Sótano, Avión, Cementerio, Muñeca, Hacienda, Compromiso',
        ),
        topic(
            'Cosas que huelen',
            'Queso, Pies, Gasolina, Colonia, Pan, Basura, Café, Ajo, Perro mojado, Lluvia, Libro nuevo, Flores, Sudor, Pescado, Incienso, Pañal',
        ),
        topic(
            'Cosas pegajosas',
            'Miel, Chicle, Celo, Velcro, Sudor, Tirita, Pulpo, Cromo, Resina, Suelo del bar, Caramelo, Lapa, Pegatina, Canción, Ex, Mocos',
        ),
        topic(
            'Hacen ruido',
            'Taladro, Bebé, Moto, Vecino, Gallo, Petardo, Ronquido, Campana, Sirena, Batidora, Tacones, Trompeta, Trueno, Patatas, Mosquito, Alarma',
        ),
        topic(
            'Van en pareja',
            'Calcetines, Zapatos, Novios, Tijeras, Gemelos, Pendientes, Guantes, Sal y pimienta, Palillos, Ojos, Policías, Esposas, Dados, Alas, Tango, Pedales',
        ),
        topic(
            'Cosas redondas',
            'Pelota, Pizza, Luna, Moneda, Rueda, Botón, Donut, Reloj, Globo, Naranja, Ombligo, Plato, Canica, Planeta, Rotonda, Albóndiga',
        ),
        topic(
            'Cosas con agujeros',
            'Queso, Donut, Colador, Calcetín, Flauta, Aguja, Rallador, Red, Golf, Botón, Nariz, Esponja, Cerradura, Regadera, Carretera, Presupuesto',
        ),
        topic(
            'Se rompen',
            'Vaso, Corazón, Promesa, Hueso, Móvil, Huevo, Récord, Silencio, Espejo, Uña, Pantalón, Hielo, Jarrón, Familia, Lavadora, Piñata',
        ),
        topic(
            'Regalos regulares',
            'Calcetines, Corbata, Colonia, Taza, Vela, Bufanda, Marco, Sartén, Báscula, Pijama, Llavero, Cactus, Imán, Libro ajeno, Desodorante, Nada',
        ),
        topic(
            'Manías',
            'Uñas, Rascarse, Silbar, Contar, Madrugar, Ordenar, Interrumpir, Suspirar, Aplazar, Corregir, Crujir dedos, Cotillear, Roncar, Llegar antes, Acumular, Quejarse',
        ),
        topic(
            'En casa de la abuela',
            'Croquetas, Tapete, Mantilla, Caldo, Dinero, Mecedora, Caja galletas, Foto antigua, Rosario, Punto, Brasero, Figuritas, Radio, Siesta, Tupper, Besos',
        ),
        topic(
            'Nostalgia noventera',
            'Tamagotchi, Nokia, Messenger, Walkman, Game Boy, Disquete, VHS, Casete, Polaroid, Tazos, Blockbuster, Furby, Módem, Riñonera, Yoyó, Cabina',
        ),
        topic(
            'En una peli de terror',
            'Motosierra, Sótano, Muñeca, Grito, Apagón, Cabaña, Máscara, Ouija, Exorcista, Niebla, Niña rara, Espejo, Ruido, Cementerio, Teléfono, Payaso',
        ),
        topic(
            'Señales de que eres mayor',
            'Lumbago, Siesta, Manta, Canas, Hipoteca, Bufanda, Cenar pronto, Gafas, Infusión, Quejarse, Pastillero, Obras, Arrugas, Nietos, Zapatillas, Refranes',
        ),
        topic(
            'Dan pereza',
            'Lunes, Mudanza, Gimnasio, Planchar, Reunión, Renta, Madrugar, Dentista, Fregar, Cuestas, Cola, Aparcar, Actualizar, Dieta, Cambio ropa, Aspiradora',
        ),
    ],
    picante: [
        topic(
            'Primera cita',
            'Cena, Beso, Nervios, Colonia, Silencio, Flores, Mentira, Cine, Cuenta, Escote, Paseo, Ex, Vino, Mariposas, Plantón, Taxi',
        ),
        topic(
            'Ligar por internet',
            'Match, Foto falsa, Biografía, Audio, Emoji, Berenjena, Bloquear, Cita, Fantasma, Visto, Superlike, Filtro, Torso, Casado, Horóscopo, Captura',
        ),
        topic(
            'Noche de pasión',
            'Velas, Lencería, Masaje, Champán, Ducha, Mordisco, Condón, Música, Vecinos, Pétalos, Agujetas, Sábanas, Cosquillas, Espejo, Gemido, Ronquido',
        ),
        topic(
            'Despedida de solteros',
            'Diadema, Estríper, Resaca, Limusina, Disfraz, Tatuaje, Chupito, Karaoke, Secreto, Esposas, Autobús, Camiseta, Casino, Suegra, Vídeo, Desmayo',
        ),
        topic(
            'La mañana siguiente',
            'Resaca, Calcetines, Nombre, Excusa, Desayuno, Ibuprofeno, Rímel, Nota, Portazo, Mensaje, Vergüenza, Ducha, Chupetón, Taxi, Tanga, Compañero',
        ),
        topic(
            'Dramas de pareja',
            'Celos, Suegra, Ronquidos, Mudanza, Infidelidad, Terapia, Silencio, Portazo, Sofá, Divorcio, Contraseña, Reproche, Tapa váter, Perdón, Aniversario, Mando',
        ),
        topic(
            'Dónde besarse',
            'Portal, Ascensor, Coche, Cine, Playa, Probador, Sofá, Barra, Azotea, Oficina, Lluvia, Cuello, Boda, Noria, Tienda, Aeropuerto',
        ),
    ],
};

/** `Tema: palabra, palabra…`, with exactly the words that fill the board. */
export const parseTopicLine = (line: string): Topic | null => {
    const colon = line.indexOf(':');
    if (colon < 0) return null;
    const parsed = {
        theme: line.slice(0, colon).trim(),
        words: line
            .slice(colon + 1)
            .split(',')
            .map((word) => word.trim())
            .filter((word) => word !== ''),
    };
    return isTopic(parsed) ? parsed : null;
};

export const camaleonContent: GameContent<Topic> = {
    packs: PACKS,
    // The first word too: a table's own «Animales» is not the one in the box.
    idOf: ({ theme, words }) => fold(`${theme}|${words[0]}`),
    // A theme takes a while to write; a table with four of its own can already play only those.
    minItems: 4,
    custom: {
        placeholder: 'Nuestro pueblo: Plaza, Bar de Pepe, Frontón, Río…',
        help: `Un tema por línea: el nombre, dos puntos y ${BOARD_SIZE} palabras distintas separadas por comas.`,
        maxItems: 100,
        parseLine: parseTopicLine,
    },
};
