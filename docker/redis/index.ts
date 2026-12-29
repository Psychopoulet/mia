// deps

    // externals
    import { RedisClient } from "bun"; // runtime builtin, not an npm dependency

// consts

    const REDIS_URL: string = String(process.env.REDIS_URL ?? "rediss://default:mia@redis:6379/0");
    const CHANNEL: string = "message";

    const WS_PORT: number = 8001;
    const WS_TOPIC: string = "events";

// module

async function start (): Promise<void> {

    const server = Bun.serve({
        "hostname": "0.0.0.0",
        "port": WS_PORT,
        "fetch": (req: Request, bunServer: Bun.Server<undefined>): Response | undefined => {

            if (bunServer.upgrade(req)) {
                return;
            }

            return new Response("Upgrade failed", {
                "status": 500
            });

        },
        "websocket": {
            "open": (ws: Bun.ServerWebSocket<undefined>): void => {
                ws.subscribe(WS_TOPIC);
            }
        }
    });

    const redis: RedisClient = new RedisClient(REDIS_URL);

    await redis.connect();
    await redis.subscribe(CHANNEL, (message: string): void => {

        if ("" === message) {
            return;
        }

        console.log(message);
        server.publish(WS_TOPIC, message);

    });

}

start().catch((err: Error): void => {
    console.error(err.message);
});
