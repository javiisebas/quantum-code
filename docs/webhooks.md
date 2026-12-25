# Webhooks

Quantum Arcade puede avisar a otros servicios de lo que pasa en las salas: un canal de Discord o de
Slack, una hoja de cálculo o un servidor propio. Sin configurar no hace nada, y un aviso que falla
nunca frena una partida.

## Configurarlo

| Variable                 | Para qué                                                |
| ------------------------ | ------------------------------------------------------- |
| `QUANTUM_WEBHOOK_URL`    | Una o varias direcciones `http(s)`, separadas por comas |
| `QUANTUM_WEBHOOK_SECRET` | _(opcional)_ Con ella, cada envío va firmado            |

Si una dirección lleva una coma, se escribe `%2C`. Las repetidas cuentan una vez y las que no son
válidas se ignoran, con un aviso en el registro.

La dirección es un secreto como otro cualquiera: quien la tenga puede escribir en tu canal. Ni ella ni
el secreto aparecen nunca en el registro del servidor.

## Eventos

| `type`         | Cuándo                                         | Quién lo cuenta |
| -------------- | ---------------------------------------------- | --------------- |
| `room.created` | Se abre una sala nueva (recuperarla no cuenta) | El servidor     |
| `game.started` | El anfitrión empieza una partida               | El anfitrión    |
| `game.ended`   | Una partida llega al final                     | El anfitrión    |
| `room.closed`  | El anfitrión cierra la sala                    | El servidor     |

En una sala caben varias partidas, así que puede haber varios `game.started` y `game.ended`. Una sala
que se abandona caduca sola y no avisa.

## Qué se envía

Un `POST` con JSON:

```json
{
    "id": "0d1f6f0e-6d8c-4c57-9a55-0c4b6a0e2f7d",
    "type": "game.started",
    "game": "bomba",
    "code": 123456,
    "at": 1766650000000,
    "meta": { "players": 5 }
}
```

`meta` es opcional y solo lleva números (10 como mucho): los nombres de los jugadores no salen nunca.
`at` va en milisegundos.

| Cabecera              | Contenido                                                              |
| --------------------- | ---------------------------------------------------------------------- |
| `X-Quantum-Event`     | El tipo de evento                                                      |
| `X-Quantum-Delivery`  | El mismo `id` del cuerpo; no cambia entre reintentos                   |
| `X-Quantum-Timestamp` | El momento del evento, en segundos                                     |
| `X-Quantum-Signature` | `sha256=` y el HMAC-SHA256 de `timestamp.cuerpo` (solo si hay secreto) |

### Discord y Slack

Se reconocen por el nombre del servidor (`discord.com`, `discordapp.com`, `hooks.slack.com`) y reciben
una frase en su formato, por ejemplo «💣 ¡Empieza La Bomba con 5 jugadores! Sala 123456.». Basta con
pegar la dirección que da cada uno. La frase usa `meta.players` y `meta.rounds` si llegan.

## Reintentos

Cada intento espera 5 segundos como máximo. Si no hay respuesta, o es un 408, un 429 o un 5xx, se
reintenta tras 1 y 3 segundos: tres intentos en total. Si la respuesta trae `Retry-After` en segundos,
se respeta hasta 10. Cualquier otra respuesta que no sea 2xx, también una redirección, es definitiva.

Conviene responder 2xx enseguida y trabajar después. Un mismo aviso puede llegar dos veces, y dos
avisos seguidos pueden llegar cambiados de orden: descarta los repetidos por `id` y ordena por `at`.

## Comprobar la firma

Se calcula sobre el cuerpo tal como llega, antes de convertirlo desde JSON:

```js
import { createHmac, timingSafeEqual } from 'node:crypto';

export async function POST(request) {
    const body = await request.text();
    const timestamp = request.headers.get('x-quantum-timestamp') ?? '';
    const received = Buffer.from(request.headers.get('x-quantum-signature') ?? '');
    const expected = Buffer.from(
        'sha256=' +
            createHmac('sha256', process.env.QUANTUM_WEBHOOK_SECRET)
                .update(`${timestamp}.${body}`)
                .digest('hex'),
    );

    const authentic = received.length === expected.length && timingSafeEqual(received, expected);
    // Un envío legítimo tarda segundos en llegar; uno viejo es una copia que alguien reenvía.
    const recent = Math.abs(Date.now() / 1000 - Number(timestamp)) < 300;
    if (!authentic || !recent) return new Response(null, { status: 401 });

    const event = JSON.parse(body);
    // …
    return new Response(null, { status: 204 });
}
```

## Por dentro

- `src/platform/events/webhooks.ts` envía, y siempre se llama dentro de `after()`: la respuesta al
  móvil no espera a nadie. `webhook-format.ts` es la parte pura (destinos, mensajes y firma).
- `POST /api/room/<juego>/event` recibe `{ code, type, meta? }` con el token del anfitrión y solo admite
  `game.started` y `game.ended`. Desde el navegador se llama con `reportGameEvent` de
  `@/platform/events`, que nunca falla.
