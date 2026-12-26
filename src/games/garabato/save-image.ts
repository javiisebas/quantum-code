import { decodeSketch, INKS, PAPER, pathOf, PEN_WIDTHS, SHEET } from './sketch';

/** A drawing with its real title and whoever drew it, ready to hang. */
export interface Picture {
    id: string;
    title: string;
    artist: string;
    strokes: string;
}

const BACKGROUND = '#030712';
const TILE = 480;
const GAP = 32;
const TITLE_SIZE = 26;
const TITLE_LINES = 3;
const CAPTION = TITLE_SIZE * 1.25 * TITLE_LINES + 44;

/** Break `text` in lines no wider than `width`, as told by `measure`. */
export const wrapText = (
    text: string,
    width: number,
    measure: (line: string) => number,
): string[] => {
    const lines: string[] = [];
    let line = '';
    for (const word of text.split(' ')) {
        const longer = line ? `${line} ${word}` : word;
        if (line && measure(longer) > width) {
            lines.push(line);
            line = word;
        } else {
            line = longer;
        }
    }
    return line ? [...lines, line] : lines;
};

const paintPicture = (context: CanvasRenderingContext2D, picture: Picture, font: string) => {
    context.save();
    context.beginPath();
    context.rect(0, 0, TILE, TILE);
    context.fillStyle = PAPER;
    context.fill();
    context.clip();
    context.scale(TILE / SHEET, TILE / SHEET);
    context.lineCap = 'round';
    context.lineJoin = 'round';
    for (const { color, size, points } of decodeSketch(picture.strokes) ?? []) {
        context.strokeStyle = INKS[color].hex;
        context.lineWidth = PEN_WIDTHS[size];
        context.stroke(new Path2D(pathOf(points)));
    }
    context.restore();

    context.textAlign = 'center';
    context.textBaseline = 'top';
    context.fillStyle = '#ffffff';
    context.font = `700 ${TITLE_SIZE}px ${font}`;
    const lines = wrapText(picture.title, TILE, (line) => context.measureText(line).width);
    const shown = lines.slice(0, TITLE_LINES);
    shown.forEach((line, index) =>
        context.fillText(line, TILE / 2, TILE + 14 + index * TITLE_SIZE * 1.25, TILE),
    );
    context.fillStyle = '#9ca3af';
    context.font = `500 20px ${font}`;
    const below = TILE + 20 + shown.length * TITLE_SIZE * 1.25;
    context.fillText(`de ${picture.artist}`, TILE / 2, below, TILE);
};

const paintGallery = (pictures: readonly Picture[]): Promise<Blob | null> => {
    const columns = Math.ceil(Math.sqrt(pictures.length));
    const rows = Math.ceil(pictures.length / columns);
    const canvas = document.createElement('canvas');
    canvas.width = columns * (TILE + GAP) + GAP;
    canvas.height = rows * (TILE + CAPTION + GAP) + GAP;
    const context = canvas.getContext('2d');
    if (!context) return Promise.resolve(null);
    context.fillStyle = BACKGROUND;
    context.fillRect(0, 0, canvas.width, canvas.height);
    const font = getComputedStyle(document.body).fontFamily || 'sans-serif';
    pictures.forEach((picture, index) => {
        context.save();
        context.translate(
            GAP + (index % columns) * (TILE + GAP),
            GAP + Math.floor(index / columns) * (TILE + CAPTION + GAP),
        );
        paintPicture(context, picture, font);
        context.restore();
    });
    return new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
};

const download = (blob: Blob, fileName: string) => {
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    link.click();
    // Safari reads the file a moment after the click.
    window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
};

/**
 * Save the pictures as one PNG, made on this device. A phone gets its share sheet, which is where
 * «Guardar imagen» lives; a computer, a download. Returns whether it could.
 */
export const savePictures = async (pictures: readonly Picture[]): Promise<boolean> => {
    try {
        const blob = await paintGallery(pictures);
        if (!blob) return false;
        const file = new File([blob], 'garabato.png', { type: 'image/png' });
        const isPhone = window.matchMedia('(pointer: coarse)').matches;
        if (isPhone && navigator.canShare?.({ files: [file] })) {
            try {
                await navigator.share({ files: [file] });
                return true;
            } catch (error: unknown) {
                // Closing the sheet is an answer; anything else still leaves the download.
                if (error instanceof DOMException && error.name === 'AbortError') return true;
            }
        }
        download(blob, file.name);
        return true;
    } catch {
        return false;
    }
};
