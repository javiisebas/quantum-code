export const ROLE_IDS = ['lobo', 'vidente', 'bruja', 'cazador', 'cupido', 'aldeano'] as const;
export type Role = (typeof ROLE_IDS)[number];

export interface RoleInfo {
    label: string;
    plural: string;
    emoji: string;
    side: 'pueblo' | 'lobos';
    /** What the card says: what you can do and when. */
    power: string;
}

export const ROLES: Record<Role, RoleInfo> = {
    lobo: {
        label: 'Lobo',
        plural: 'Lobos',
        emoji: '🐺',
        side: 'lobos',
        power: 'De noche elegís presa entre todos los lobos. De día, cara de no haber roto un plato.',
    },
    vidente: {
        label: 'Vidente',
        plural: 'Videntes',
        emoji: '🔮',
        side: 'pueblo',
        power: 'Cada noche ves la carta de una persona. Cuéntalo con cuidado: los lobos también escuchan.',
    },
    bruja: {
        label: 'Bruja',
        plural: 'Brujas',
        emoji: '🧪',
        side: 'pueblo',
        power: 'Antes del alba sabes a quién han atacado. Tienes una poción para salvar y otra para eliminar. Una de cada en toda la partida.',
    },
    cazador: {
        label: 'Cazador',
        plural: 'Cazadores',
        emoji: '🏹',
        side: 'pueblo',
        power: 'Si caes, de noche o de día, te llevas a quien quieras por delante.',
    },
    cupido: {
        label: 'Cupido',
        plural: 'Cupidos',
        emoji: '💘',
        side: 'pueblo',
        power: 'La primera noche unes a dos personas, y puedes ser una. Si cae una, cae la otra.',
    },
    aldeano: {
        label: 'Aldeano',
        plural: 'Aldeanos',
        emoji: '🧑‍🌾',
        side: 'pueblo',
        power: 'Sin poderes, pero con voto y con olfato. Escucha, pregunta y desconfía.',
    },
};

export const isRole = (value: unknown): value is Role => ROLE_IDS.some((role) => role === value);
