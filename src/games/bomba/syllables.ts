/** Where the syllable has to be in the word. */
export type Place = 'start' | 'end' | 'inside';

export interface Syllable {
    text: string;
    place: Place;
}

/**
 * Common ones only: whoever holds the bomb has seconds, so each must bring dozens of everyday words
 * to mind. The spelling is what counts, and accents never do.
 */
const BANK: Record<Place, string> = {
    start: `
        al ar an as ba be bo bu ca can car co com con cor cu cha chi cho de des di do en es ex fa fe
        fi fo fu ga gra go gu ha he hi ho hu in ju la le li lo lu lla ma man mar me men mi mo mon mu
        na ne ni no nu pa pan par pe per pi pla po por pre pro pu ra re ri ro ru sa sal san se sen si
        so sol su sub ta te ten ter ti to tor tra tri va ve ven vi vol
    `,
    end: `
        aje al ano ar ado ada ble bo ca cha cho cia cio cion co da dad do dor dora dura ente er era
        ero eta eza ga go ia ica ico illa illo ina ino ir ista ita ito ja jo la llo lla lo
        ma mente mento mo na no nte on osa oso ota pa po ra ria rio ro rra rro sa sion so ta te tor
        to tra tro ura va vo za zo
    `,
    inside: `
        amb ana and ant ara arr art bra bre bri cal can car cha che chi com con cor cre cue der
        ell emp enc ent era err esc est gra gue gui ica igu ill imp ina ind ing int ira ist
        lan len lla lle man mar mbr men mer min mon nci nte orr ort pan par per pla por pre pri que
        qui rad ran res rra rre rri rro rta sca sco sta sto tan tar ten ter tir tor tra tre tri tro
        uer uel ven ver vi
    `,
};

const read = (place: Place): Syllable[] =>
    [...new Set(BANK[place].split(/\s+/).filter(Boolean))].map((text) => ({
        text: text.toUpperCase(),
        place,
    }));

export const SYLLABLES: readonly Syllable[] = [...read('start'), ...read('end'), ...read('inside')];

export const syllableId = ({ text, place }: Syllable): string => `${place}:${text}`;

const PLACE_LABEL: Record<Place, string> = {
    start: 'Una palabra que empiece por',
    end: 'Una palabra que termine en',
    inside: 'Una palabra que contenga',
};

export const placeLabel = (place: Place): string => PLACE_LABEL[place];
