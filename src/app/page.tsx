import { gameManifests } from '@/games/registry';
import { Button } from '@/platform/ui/Button';
import { Chip } from '@/platform/ui/Chip';
import { Eyebrow } from '@/platform/ui/Eyebrow';
import { Screen } from '@/platform/ui/Screen';
import { Surface } from '@/platform/ui/Surface';
import { TopBar } from '@/platform/ui/TopBar';
import Link from 'next/link';
import { BiQr, BiRightArrowAlt } from 'react-icons/bi';
import { Catalogue } from './Catalogue';

/**
 * The arcade home: two doors, one for whoever holds a code and one for whoever sets the game up.
 * They are stated as a pair because joining is not a utility link; it is half of what this page
 * is for.
 */
const JoinDoor = () => (
    <Surface className="relative flex flex-col gap-6 overflow-hidden p-6 sm:flex-row sm:items-center sm:justify-between sm:gap-8 sm:p-7">
        <div
            aria-hidden="true"
            className="pointer-events-none absolute -left-16 -top-20 h-56 w-56 rounded-full bg-gradient-to-br from-purple-500/25 to-transparent blur-3xl"
        />

        <div className="relative flex items-center gap-4 sm:gap-5">
            <Surface
                tone="inset"
                radius="2xl"
                className="flex size-12 shrink-0 items-center justify-center text-purple-300 sm:size-14"
            >
                <BiQr size={26} />
            </Surface>
            <div className="min-w-0">
                <Eyebrow className="text-purple-300">Soy jugador</Eyebrow>
                <h2 className="mt-1 text-xl font-bold text-white sm:text-2xl">
                    Únete con un código
                </h2>
                <p className="mt-1 text-sm leading-relaxed text-gray-400">
                    Escanea el QR o escribe los 6 dígitos de la sala.
                </p>
            </div>
        </div>

        <Button
            as={Link}
            href="/join"
            variant="primary"
            className="relative w-full shrink-0 sm:w-auto"
            endContent={<BiRightArrowAlt size={20} />}
        >
            Tengo un código
        </Button>
    </Surface>
);

export default function ArcadeHomePage() {
    return (
        // The one page rail and the one `<TopBar>`, exactly as every game screen has them: the
        // home page used to hand-roll a header of its own inside a NARROWER page (`max-w-5xl`),
        // so stepping from the catalogue into a game visibly jumped the chrome sideways and
        // swapped one header for a different one. It is the only `height="scroll"` screen in the
        // arcade — a catalogue is genuinely long, and is the one thing allowed to page-scroll.
        <Screen height="scroll" className="gap-8 pb-16 sm:gap-10">
            {/* No home key: this IS home. */}
            <TopBar
                back={null}
                emoji="🕹️"
                title="Quantum Arcade"
                right={<Chip>{gameManifests.length} juegos</Chip>}
            />

            {/*
             * The one heading in the arcade that is NOT the screen's identity — the top bar
             * carries that. This is the product's promise, and the home page is the only screen
             * with something to promise, so it stays: centred, in the body, as a lede.
             */}
            <div className="flex flex-col items-center pt-2 text-center sm:pt-6">
                <h2 className="text-4xl font-bold tracking-tight text-white sm:text-6xl">
                    Juegos de fiesta
                </h2>
                <p className="mt-4 max-w-xl text-balance text-base text-gray-300 sm:text-lg">
                    Cada uno con su móvil, con tele o sin ella. Sin instalar nada.
                </p>
            </div>

            <JoinDoor />

            <Catalogue />
        </Screen>
    );
}
