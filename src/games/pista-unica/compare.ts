/**
 * When two Spanish words count as the same one. The whole game hangs from this: the table can put
 * right what it gets wrong, but nobody will play a game that has to be corrected on every card.
 *
 *  - `same`: equal but for case, accents, plural or gender («Gatos» and «gata»).
 *  - `near`: the same root or a slip of the finger («pan» and «panadero», «monstruo» and «mostruo»).
 */
export type Likeness = 'same' | 'near';

/** Lower case, no accents, and nothing but letters and digits. «ñ» is a letter of its own. */
export const normalize = (text: string): string =>
    text
        .normalize('NFC')
        .toLocaleLowerCase('es')
        .split('ñ')
        .map((part) =>
            part
                .normalize('NFD')
                .replace(/\p{M}/gu, '')
                .replace(/[^\p{L}\p{N}]/gu, ''),
        )
        .join('ñ');

/** Pairs that the rules below would join and that have nothing to do with each other. */
const UNRELATED = new Set(
    [
        'bala/balo bola/bolo bota/bote bota/boto caballa/caballo calla/calle carabina/carabino',
        'cartera/cartero casa/caso cera/cero cigarra/cigarro copa/copo corte/corta corto/corta',
        'cuba/cubo cuenta/cuento cura/curo foca/foco grada/grado lima/limo libra/libro llama/llamo',
        'manga/mango marca/marco masa/maso media/medio moca/moco moda/modo monta/monte mora/moro',
        'pala/palo parta/parte pasa/paso pasta/pasto pata/pato pela/pelo pera/pero pesa/peso',
        'pimienta/pimiento pita/pito plata/plato plaza/plazo polla/pollo pola/polo puerta/puerto',
        'punta/punto rama/ramo rata/rato raya/rayo ria/rio rosca/rosco seta/seto sobra/sobre',
        'suela/suelo tapa/tapo tarda/tarde tinta/tinte tira/tiro valla/valle vela/velo viña/viño',
        'altar/alto anima/animal bailar/baile banda/bandera bomba/bombero bomba/bombon camara/camarero',
        'carrete/carretera carta/carton casco/cascada cinta/cintura coraza/corazon corte/cortina',
        'cuerda/cordero culto/cultura favor/favorito marte/martes monte/monton mosca/mosquito',
        'pasta/pastor placa/placer poste/postal pasta/pastilla salvo/salvaje talla/taller torno/tornado',
        'visa/visita carta/cartera luna/lunes cielo/celoso suelo/solar corona/cuero',
        'melon/miel tanga/tango vaca/vacacion',
        'acta/acto arca/arco bomba/bombo caña/caño carga/cargo cinta/cinto cuadra/cuadro',
        'falla/fallo fonda/fondo manta/manto marea/mareo partida/partido pulpa/pulpo rueda/ruedo',
        'talla/tallo teja/tejo tormenta/tormento tuba/tubo',
        'calar/calor campana/campo cantera/canto carrera/carro colar/color coral/cuero granada/grano',
        'medida/miedo medir/miedo parto/partido pelota/piel placa/placaje terraza/tierra terror/tierra',
        'torta/tortura ventana/viento',
        'abajo/ajo ajo/bajo ajo/debajo ajo/trabajo oro/coro oro/loro oro/tesoro oro/toro eco/hueco',
        'eco/seco sal/salida sal/salon sal/salsa sal/salto sal/salud acero/cero globo/lobo',
        'granada/rana nata/natacion novela/vela',
    ]
        .join(' ')
        .split(' ')
        .map((pair) => pair.split('/').sort().join('/')),
);

/** The word itself and whatever it may be the plural of. */
const singulars = (word: string): string[] => {
    const forms = [word];
    if (word.length >= 4 && word.endsWith('s')) forms.push(word.slice(0, -1));
    if (word.length >= 5 && word.endsWith('es')) forms.push(word.slice(0, -2));
    if (word.length >= 5 && word.endsWith('ces')) forms.push(`${word.slice(0, -3)}z`);
    if (word.length >= 6 && word.endsWith('eis')) forms.push(`${word.slice(0, -2)}y`);
    return forms;
};

const areUnrelated = (formsA: string[], formsB: string[]): boolean =>
    formsA.some((a) => formsB.some((b) => UNRELATED.has([a, b].sort().join('/'))));

/** «gato» and «gata», «doctor» and «doctora». */
const isGenderPair = (a: string, b: string): boolean => {
    const [short, long] = a.length <= b.length ? [a, b] : [b, a];
    if (short.length === long.length) {
        return (
            short.length >= 3 &&
            short.slice(0, -1) === long.slice(0, -1) &&
            [short.at(-1), long.at(-1)].sort().join('') === 'ao'
        );
    }
    return short.length >= 4 && /[rnlsz]$/.test(short) && long === `${short}a`;
};

/** How it sounds, so that a misspelt clue still meets its twin: «vaca» and «baca». */
const sound = (word: string): string =>
    word
        .replace(/ch/g, 'ʧ')
        .replace(/g(?=[ei])/g, 'j')
        .replace(/gu(?=[ei])/g, 'g')
        .replace(/qu(?=[ei])/g, 'k')
        .replace(/c(?=[ei])/g, 'z')
        .replace(/c/g, 'k')
        .replace(/v/g, 'b')
        .replace(/ll/g, 'y')
        .replace(/h/g, '');

/** Endings by what is left before them, which is what tells a root from a coincidence. */
const endings = (list: string): Set<string> =>
    new Set(list.split(' ').flatMap((ending) => [ending, sound(ending)]));

const DIMINUTIVE = endings('ito ita cito cita ecito ecita');
const LEXICAL_DIMINUTIVE = endings('illo illa cillo cilla ecillo ecilla');
const DERIVED = endings(
    'ero era eria ista ismo al ar er ir ado ada ido ida ador adora edor edora idor idora ante ente ' +
        'iente ando iendo ino ina eño eña oso osa ario aria aje mente miento amiento cion acion ura ' +
        'teria tera ano ana iano iana eda esco ear izar or ora azo aza ote ota on ona arin arina uelo uela',
);
/** For a whole word as short as «pan», «mar» or «sol». */
const FROM_SHORT = endings(
    'ito ita ecito ecita ero era eria adero adera aderia ino ina inero ar ear azo',
);

/** The word without its last vowel. */
const stemOf = (word: string): string => (word.length >= 4 ? word.replace(/[aeo]$/, '') : word);

/** What its derived words may start with: «café»tería, «zapat»ero, and «port»ero from «puerta». */
const stemsOf = (word: string): { stem: string; isSpelling: boolean }[] => {
    const stem = stemOf(word);
    return [
        { stem: word, isSpelling: false },
        { stem, isSpelling: false },
        { stem: stem.replace('ue', 'o'), isSpelling: stem.includes('ue') },
        { stem: stem.replace('ie', 'e'), isSpelling: stem.includes('ie') },
    ];
};

const isDerived = (base: string, word: string): boolean =>
    word.length > base.length &&
    stemsOf(base).some(({ stem, isSpelling }) => {
        if (stem.length < 3 || !word.startsWith(stem)) return false;
        // A change like that is no coincidence, so it vouches for a shorter root.
        const minDerived = isSpelling ? 3 : 4;
        const ending = word.slice(stem.length);
        return (
            DIMINUTIVE.has(ending) ||
            (stem.length >= 5 && LEXICAL_DIMINUTIVE.has(ending)) ||
            (stem.length >= minDerived && DERIVED.has(ending)) ||
            (base.length === 3 && /[^aeiou]$/.test(base) && FROM_SHORT.has(ending))
        );
    });

/** Families whose members share a root without one of them being it: «pintor» and «pintura». */
const FAMILIES: { endings: string[]; minRoot: number; infinitives: string[] }[] = [
    {
        endings: 'ar ador adora ado ada ando ante arin arina or ora ura'.split(' '),
        minRoot: 4,
        infinitives: ['ar'],
    },
    {
        endings: 'er ir edor edora idor idora ido ida iendo ente iente'.split(' '),
        minRoot: 4,
        infinitives: ['er', 'ir'],
    },
    { endings: ['ero', 'era', 'eria'], minRoot: 4, infinitives: [] },
];

const areSiblings = (a: string, b: string): boolean =>
    FAMILIES.some((family) =>
        family.endings.some((first) => {
            if (!a.endsWith(first)) return false;
            const root = a.slice(0, -first.length);
            if (root.length < 3 || !b.startsWith(root)) return false;
            const second = b.slice(root.length);
            // An infinitive vouches for a shorter root: «beber» and «bebida».
            const known = family.infinitives.some(
                (ending) => ending === first || ending === second,
            );
            return family.endings.includes(second) && (known || root.length >= family.minRoot);
        }),
    );

/** Two letters swapped, or one missing from a long word. A changed letter is usually another word. */
const isSlip = (a: string, b: string): boolean => {
    const [short, long] = a.length <= b.length ? [a, b] : [b, a];
    let at = 0;
    while (at < short.length && short[at] === long[at]) at += 1;
    if (short.length === long.length) {
        return (
            short.length >= 5 &&
            short[at] === long[at + 1] &&
            short[at + 1] === long[at] &&
            short.slice(at + 2) === long.slice(at + 2)
        );
    }
    return (
        short.length >= 7 &&
        long.length === short.length + 1 &&
        short.slice(at) === long.slice(at + 1)
    );
};

const somePair = (
    a: string[],
    b: string[],
    matches: (first: string, second: string) => boolean,
): boolean => a.some((first) => b.some((second) => matches(first, second)));

/** How alike two clues are, or null when they are two different words. */
export const likeness = (first: string, second: string): Likeness | null => {
    const [a, b] = [normalize(first), normalize(second)];
    if (!a || !b) return null;
    if (a === b) return 'same';

    const [formsA, formsB] = [singulars(a), singulars(b)];
    if (areUnrelated(formsA, formsB)) return null;
    if (somePair(formsA, formsB, (x, y) => x === y || isGenderPair(x, y))) return 'same';

    const related = (x: string, y: string) =>
        isDerived(x, y) || isDerived(y, x) || areSiblings(x, y);
    const [soundsA, soundsB] = [formsA.map(sound), formsB.map(sound)];
    return isSlip(a, b) ||
        somePair(soundsA, soundsB, (x, y) => x === y) ||
        // «jefe» and «jefa», but also «clave» and «clava»: alike is as far as it can go.
        somePair(formsA, formsB, (x, y) => x.length >= 4 && x === y.replace(/a$/, 'e')) ||
        somePair(formsA, formsB, (x, y) => x.length >= 4 && y === x.replace(/a$/, 'e')) ||
        somePair(formsA, formsB, related) ||
        somePair(soundsA, soundsB, related)
        ? 'near'
        : null;
};

const LINKING_WORDS = new Set('de del la las el los un una y con sin por para en a al'.split(' '));

/** The words of an entry that mean something: «Torre de control» is «torre» and «control». */
const contentWords = (text: string): string[] => {
    const words = text.split(/\s+/).filter((word) => normalize(word) !== '');
    const kept = words.filter((word) => !LINKING_WORDS.has(normalize(word)));
    return kept.length > 0 ? kept : words;
};

/** How much a clue gives the word away: being it, being part of it or having it inside. */
export const likenessToWord = (clue: string, word: string): Likeness | null => {
    const given = normalize(clue);
    let found: Likeness | null = null;
    for (const part of [word, ...contentWords(word)]) {
        const like = likeness(clue, part);
        if (like === 'same') return 'same';
        const hidden = normalize(part);
        // «tesoro» has «oro» inside only by chance.
        if (areUnrelated(singulars(given), singulars(hidden))) continue;
        const holds =
            (hidden.length >= 4 && given.includes(hidden)) ||
            (hidden.length === 3 && (given.startsWith(hidden) || given.endsWith(hidden))) ||
            (given.length >= 4 && hidden.includes(given));
        if (like || holds) found = 'near';
    }
    return found;
};

/**
 * Whether an answer is the word, forgiving how it is written. A cousin («portero» for «puerta») is
 * not a hit: that is for the table to forgive.
 */
export const isRightAnswer = (answer: string, word: string): boolean => {
    const guess = normalize(contentWords(answer).join(' '));
    const target = normalize(contentWords(word).join(' '));
    if (!guess) return false;
    if (guess === target || likeness(guess, target) === 'same') return true;
    if (areUnrelated(singulars(guess), singulars(target))) return false;
    if (sound(guess) === sound(target) || isSlip(guess, target)) return true;
    const changed = [...target].filter((letter, index) => letter !== guess[index]).length;
    return target.length >= 8 && guess.length === target.length && changed === 1;
};
