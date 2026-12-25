/** A Sintonía card: two opposite ideas with everything arguable in between. */
export interface Spectrum {
    /** Left pole (needle at 0). */
    left: string;
    /** Right pole (needle at 100). */
    right: string;
}

/**
 * La baraja. Una carta vale si el punto MEDIO da para discutir y si cualquiera entiende los dos
 * extremos a la primera. Por eso no hay medidas (frío/caliente, pequeño/grande): ahí la pista
 * tiene respuesta correcta y se acaba el juego. Tampoco sinónimos entre cartas ni sí/no.
 * Español de España, apta para todos los públicos.
 */
export const SPECTRUMS: readonly Spectrum[] = [
    // --- Gustos y opiniones ---
    { left: 'Sobrevalorado', right: 'Infravalorado' },
    { left: 'Placer culpable', right: 'Orgullo total' },
    { left: 'Cutre', right: 'Elegante' },
    { left: 'Merece la cola', right: 'Ni regalado' },
    { left: 'Pasado de moda', right: 'Lo más ahora mismo' },
    { left: 'Arte', right: 'Tomadura de pelo' },
    { left: 'Clásico para siempre', right: 'Moda de un verano' },
    { left: 'Da pereza', right: 'Da ganas' },
    { left: 'Para todos los públicos', right: 'Para muy cafeteros' },
    { left: 'Mejor en teoría', right: 'Mejor en la práctica' },
    { left: 'Aburrido', right: 'Apasionante' },
    { left: 'Lo haría gratis', right: 'Ni aunque me paguen' },

    // --- Comida y bebida ---
    { left: 'Se come con las manos', right: 'Exige cubiertos' },
    { left: 'Desayuno', right: 'Cena' },
    { left: 'Comida de resaca', right: 'Comida de dieta' },
    { left: 'Mal ingrediente para pizza', right: 'Buen ingrediente para pizza' },
    { left: 'Mejor frío', right: 'Mejor caliente' },
    { left: 'Comida de diario', right: 'Comida de boda' },
    { left: 'Lo cocina cualquiera', right: 'Solo le sale a tu abuela' },
    { left: 'Huele que alimenta', right: 'Huele que echa para atrás' },
    { left: 'Pica entre horas', right: 'Plato único' },

    // --- Planes y situaciones ---
    { left: 'Plan de enero', right: 'Plan de agosto' },
    { left: 'Plan para dos', right: 'Plan para veinte' },
    { left: 'Mala primera cita', right: 'Primera cita perfecta' },
    { left: 'Acaba bien', right: 'Acaba en urgencias' },
    { left: 'Vas en chándal', right: 'Te arreglas' },
    { left: 'Se hace a solas', right: 'Se hace en grupo' },
    { left: 'Lunes por la mañana', right: 'Viernes por la noche' },
    { left: 'Improvisado', right: 'Planeado al milímetro' },
    { left: 'Relaja', right: 'Desquicia' },
    { left: 'Pasa volando', right: 'Se hace eterno' },
    { left: 'Lo cuentas en la cena', right: 'Te lo llevas a la tumba' },
    { left: 'Mal sitio para dormirse', right: 'Buen sitio para dormirse' },
    { left: 'Peor con lluvia', right: 'Mejor con lluvia' },

    // --- Gente y convivencia ---
    { left: 'Cosa de abuelos', right: 'Cosa de chavales' },
    { left: 'Se perdona', right: 'Fin de la amistad' },
    { left: 'Buen compañero de piso', right: 'Pesadilla de compañero' },
    { left: 'De pueblo', right: 'De ciudad' },
    { left: 'Manía inofensiva', right: 'Motivo de ruptura' },
    { left: 'Bandera roja', right: 'Bandera verde' },
    { left: 'Primera cita', right: 'Diez años juntos' },
    { left: 'Se lo dices a tu jefe', right: 'Solo a tu mejor amigo' },
    { left: 'Educado', right: 'De mala educación' },
    { left: 'Héroe', right: 'Villano' },
    { left: 'Caería bien a tu madre', right: 'Tu madre lo odiaría' },
    { left: 'Va de duro', right: 'Es duro' },
    { left: 'Madruga', right: 'Trasnocha' },
    { left: 'Sigue las normas', right: 'Se las salta' },
    { left: 'Da vergüenza ajena', right: 'Da envidia' },

    // --- Dinero y cosas ---
    { left: 'Gasto justificado', right: 'Capricho indefendible' },
    { left: 'Regalo que ilusiona', right: 'Regalo que acaba en un cajón' },
    { left: 'Cómpralo barato', right: 'Aquí no escatimes' },
    { left: 'Lo usas a diario', right: 'Lo usas una vez en la vida' },
    { left: 'Imprescindible en casa', right: 'Solo ocupa sitio' },
    { left: 'Se puede prestar', right: 'Eso no se presta' },
    { left: 'Lo salvas de un incendio', right: 'Que arda' },
    { left: 'Práctico', right: 'Solo bonito' },
    { left: 'De segunda mano, sin problema', right: 'Solo nuevo' },
    { left: 'Buen disfraz', right: 'Mal disfraz' },

    // --- Habilidad y riesgo ---
    { left: 'Lo aprendes en una tarde', right: 'Lo aprendes en una vida' },
    { left: 'Talento', right: 'Pura suerte' },
    { left: 'Fácil de empezar', right: 'Difícil de dejar' },
    { left: 'Parece peligroso', right: 'Es peligroso' },
    { left: 'Útil en una isla desierta', right: 'Inútil en una isla desierta' },
    { left: 'Sobrevive a los zombis', right: 'Cae el primer día' },
    { left: 'Mal superpoder', right: 'Superpoder brutal' },
    { left: 'Lo haría un robot', right: 'Solo una persona' },
    { left: 'Trabajo soñado', right: 'Trabajo infernal' },
    { left: 'Deporte', right: 'Pasatiempo' },
    { left: 'Se nota que has practicado', right: 'Se nota que no' },
    { left: 'Consejo útil', right: 'Consejo de taza' },

    // --- Cultura ---
    { left: 'Peli de domingo', right: 'Peli de festival' },
    { left: 'Mejor el libro', right: 'Mejor la peli' },
    { left: 'Canción para llorar', right: 'Canción para bailar' },
    { left: 'Final feliz', right: 'Final trágico' },
    { left: 'Famoso de verdad', right: 'Famoso en su casa' },
    { left: 'Da risa', right: 'Da miedo' },
    { left: 'Se recordará en 100 años', right: 'Olvidado el lunes' },
    { left: 'Realista', right: 'Fantasioso' },
    { left: 'Para niños', right: 'Para adultos' },
    { left: 'Mala mascota', right: 'Mascota ideal' },
    { left: 'Animal adorable', right: 'Animal inquietante' },

    // --- Ética de andar por casa ---
    { left: 'Travesura', right: 'Delito' },
    { left: 'Mentira piadosa', right: 'Mentira imperdonable' },
    { left: 'Excusa creíble', right: 'Excusa que no cuela' },
    { left: 'Derecho básico', right: 'Privilegio' },
    { left: 'Se puede bromear', right: 'Con eso no se juega' },
    { left: 'Decisión de cabeza', right: 'Decisión de corazón' },
    { left: 'Tradición', right: 'Manía' },
    { left: 'Problema del primer mundo', right: 'Problema de verdad' },
    { left: 'Necesario', right: 'Totalmente prescindible' },

    // --- Raras y abiertas ---
    { left: 'Redondo', right: 'Puntiagudo' },
    { left: 'Normal', right: 'Rarísimo' },
    { left: 'Suena a marca', right: 'Suena a enfermedad' },
    { left: 'Nombre de perro', right: 'Nombre de persona' },
    { left: 'Ruido agradable', right: 'Ruido insoportable' },
    { left: 'Huele a verano', right: 'Huele a invierno' },
    { left: 'Orden', right: 'Caos' },
    { left: 'Suave', right: 'Bestia' },
    { left: 'Magia', right: 'Ciencia' },
    { left: 'Se ve venir', right: 'Pilla a todos por sorpresa' },
    { left: 'Vida tranquila', right: 'Vida de película' },
];
