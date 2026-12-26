import { BOMBA_ID, bombaManifest, validateBombaPayload } from './bomba/manifest';
import { CAMALEON_ID, camaleonManifest, validateCamaleonPayload } from './camaleon/manifest';
import { CHISPAS_ID, chispasManifest, validateChispasPayload } from './chispas/manifest';
import { CODENAMES_ID, codenamesManifest, validateCodenamesPayload } from './codenames/manifest';
import { GARABATO_ID, garabatoManifest, validateGarabatoPayload } from './garabato/manifest';
import {
    PISTA_UNICA_ID,
    pistaUnicaManifest,
    validatePistaUnicaPayload,
} from './pista-unica/manifest';
import {
    SIN_DECIRLO_ID,
    sinDecirloManifest,
    validateSinDecirloPayload,
} from './sin-decirlo/manifest';
import { SINTONIA_ID, sintoniaManifest, validateSintoniaPayload } from './sintonia/manifest';
import { SPYFALL_ID, spyfallManifest, validateSpyfallPayload } from './spyfall/manifest';
import {
    UNDERCOVER_ID,
    undercoverManifest,
    validateUndercoverPayload,
} from './undercover/manifest';
import { WEREWOLF_ID, werewolfManifest, validateWerewolfPayload } from './werewolf/manifest';
import type { GameServerModule } from './types';

/**
 * Server-side game registry: maps a game id to its Redis namespace and payload
 * validator. Used by the generic room API (`/api/room/[game]`) so one route serves
 * every game while still validating each game's payload with its own rules.
 *
 * Imported only by server route handlers — never pulled into a client bundle.
 */
const serverGames: Record<string, GameServerModule> = {
    [CODENAMES_ID]: {
        manifest: codenamesManifest,
        namespace: CODENAMES_ID,
        validatePayload: validateCodenamesPayload,
    },
    [CHISPAS_ID]: {
        manifest: chispasManifest,
        namespace: CHISPAS_ID,
        validatePayload: validateChispasPayload,
    },
    [CAMALEON_ID]: {
        manifest: camaleonManifest,
        namespace: CAMALEON_ID,
        validatePayload: validateCamaleonPayload,
    },
    [SINTONIA_ID]: {
        manifest: sintoniaManifest,
        namespace: SINTONIA_ID,
        validatePayload: validateSintoniaPayload,
    },
    [BOMBA_ID]: {
        manifest: bombaManifest,
        namespace: BOMBA_ID,
        validatePayload: validateBombaPayload,
    },
    [PISTA_UNICA_ID]: {
        manifest: pistaUnicaManifest,
        namespace: PISTA_UNICA_ID,
        validatePayload: validatePistaUnicaPayload,
    },
    [SIN_DECIRLO_ID]: {
        manifest: sinDecirloManifest,
        namespace: SIN_DECIRLO_ID,
        validatePayload: validateSinDecirloPayload,
    },
    [GARABATO_ID]: {
        manifest: garabatoManifest,
        namespace: GARABATO_ID,
        validatePayload: validateGarabatoPayload,
    },
    [SPYFALL_ID]: {
        manifest: spyfallManifest,
        namespace: SPYFALL_ID,
        validatePayload: validateSpyfallPayload,
    },
    [UNDERCOVER_ID]: {
        manifest: undercoverManifest,
        namespace: UNDERCOVER_ID,
        validatePayload: validateUndercoverPayload,
    },
    [WEREWOLF_ID]: {
        manifest: werewolfManifest,
        namespace: WEREWOLF_ID,
        validatePayload: validateWerewolfPayload,
    },
};

/** Resolve a game's server module by id, or null when the game is unknown. */
export const getServerGame = (id: string): GameServerModule | null => serverGames[id] ?? null;
