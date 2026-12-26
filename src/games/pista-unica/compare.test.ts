import { describe, expect, it } from 'vitest';
import { isRightAnswer, likeness, likenessToWord, normalize } from './compare';

const pairs = (table: string): string[][] =>
    table
        .trim()
        .split(/\s+/)
        .map((pair) => pair.split('/'));

const SAME = pairs(`
    Gatos/gata queso/QUESO árbol/arbol luz/luces pez/peces flor/flores león/leona
    doctor/doctoras dulce/dulces coca-cola/cocacola reloj/relojes rey/reyes jersey/jerséis
    tío/tías mes/meses niño/niñas lápiz/lápices tren/trenes francés/francesas árboles/árbol
    avión/aviones
`);

const NEAR = pairs(`
    pan/panadero panadero/panadería mar/marino mar/marinero gato/gatito flor/florero
    flor/florecita puerta/portero diente/dentista zapato/zapatería zapatero/zapatería
    pintor/pintura pintar/pintor beber/bebida comer/comida jugar/jugador bailar/bailarina
    baile/bailarín cantar/cantante canto/cantante pesca/pescador pescado/pescador vaca/baca
    hola/ola monstruo/mostruo coche/cohce jefe/jefa barco/barquito pez/pecera pez/pececito
    luz/lucero café/cafetería silla/sillón nadar/nadador volar/volante playa/playero
    cocina/cocinero libro/librería nieve/nevada viento/ventoso sal/salero sol/solecito
    árbol/arboleda correr/corredor chocolate/chocolte guitarra/guitarrista hielo/helado
    casa/casita
`);

/** Look alike and are not: cancelling any of these would spoil a card. */
const DIFFERENT = pairs(`
    casa/caso puerto/puerta plato/plata punto/punta cuento/cuenta marte/martes pato/pata
    caballo/caballa mango/manga cuerda/cordero bomba/bombero mosca/mosquito sol/soldado
    mar/marido barco/banco perro/berro queso/beso camello/cabello ladrillo/ladrón
    castillo/casta pan/panal pasta/pastor agua/paraguas casa/caza caza/cama vaso/vasco
    luna/lunes carta/cartera tarta/carta torre/torero limón/lima leche/lecho gol/golf
    café/cafre rey/reina col/collar rojo/reloj caña/cana ola/ala globo/lobo rosa/roca
    pila/pilar jamón/jarrón cabeza/cerveza cama/camión melón/melena playa/plaza
    sartén/sastre bota/botón montaña/montar luna/lunar bola/bolso tele/telón fuego/juego
    mesa/misa sangre/sangría regla/regalo dedo/dado ventana/ventaja boda/bodega bar/barco
    parque/barca sal/salsa tormenta/tormento manta/manto cinta/cinto campo/campana
    viento/ventana piel/pelota tierra/terror carro/carrera cantos/cantera partido/partida
`);

describe('normalize', () => {
    it('drops case, accents and punctuation, and keeps the ñ', () => {
        expect(normalize(' ¡Árbol! ')).toBe('arbol');
        expect(normalize('Coca-Cola')).toBe('cocacola');
        expect(normalize('PINGÜINO')).toBe('pinguino');
        expect(normalize('Año')).toBe('año');
        expect(normalize('an\u0303o')).toBe('año');
        expect(normalize('…')).toBe('');
    });
});

describe('likeness', () => {
    it.each(SAME)('%s and %s are the same', (a, b) => {
        expect([likeness(a, b), likeness(b, a)]).toEqual(['same', 'same']);
    });

    it.each(NEAR)('%s and %s are too close', (a, b) => {
        expect([likeness(a, b), likeness(b, a)]).toEqual(['near', 'near']);
    });

    it.each(DIFFERENT)('%s and %s are different clues', (a, b) => {
        expect([likeness(a, b), likeness(b, a)]).toEqual([null, null]);
    });

    it('finds nothing in common with nothing', () => {
        expect(likeness('', '')).toBeNull();
        expect(likeness('¿?', 'gato')).toBeNull();
    });
});

describe('likenessToWord', () => {
    it.each([
        ['puentes', 'Puente', 'same'],
        ['torre', 'Torre Eiffel', 'same'],
        ['paraguas', 'Agua', 'near'],
        ['agua', 'Paraguas', 'near'],
        ['girasol', 'Sol', 'near'],
        ['marinero', 'Mar', 'near'],
        ['portero', 'Puerta', 'near'],
        ['submarino', 'Mar', null],
        ['arena', 'Playa', null],
        ['tesoro', 'Oro', null],
        ['saltos', 'Sal', null],
        ['trabajo', 'Ajo', null],
        ['novela', 'Vela', null],
        ['de', 'Luna de miel', null],
    ])('«%s» for «%s»: %s', (clue, word, expected) => {
        expect(likenessToWord(clue, word)).toBe(expected);
    });
});

describe('isRightAnswer', () => {
    it.each([
        ['puentes', 'Puente'],
        ['un puente', 'Puente'],
        ['LA TORRE EIFFEL', 'Torre Eiffel'],
        ['luna miel', 'Luna de miel'],
        ['murcielago', 'Murciélago'],
        ['mursielago', 'Murciélago'],
        ['astronata', 'Astronauta'],
        ['baca', 'Vaca'],
        ['ovni', 'OVNI'],
    ])('forgives how «%s» is written for «%s»', (answer, word) => {
        expect(isRightAnswer(answer, word)).toBe(true);
    });

    it.each([
        ['banco', 'Barco'],
        ['portero', 'Puerta'],
        ['puerta', 'Puerto'],
        ['tormento', 'Tormenta'],
        ['queso', 'Beso'],
        ['torre', 'Torre Eiffel'],
        ['agua', 'Paraguas'],
        ['', 'Puente'],
        ['el', 'Puente'],
    ])('does not take «%s» for «%s»', (answer, word) => {
        expect(isRightAnswer(answer, word)).toBe(false);
    });
});
