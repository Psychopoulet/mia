// deps

    // externals
    import { RedisClient } from "bun"; // runtime builtin, not an npm dependency

    // locals
    import requiredEnv from "./env";
    import serve, { WS_TOPIC } from "./serve";

// consts

    const CHANNEL: string = "message";

// module

export default async function startRedis (): Promise<void> {

    const redis: RedisClient = new RedisClient(requiredEnv("REDIS_URL"), {
        "autoReconnect": false
    });

    redis.onclose = (err: Error): void => {
        console.error(err.message);
        process.exit(1);
    };

    await redis.connect();

    const reply: string = await redis.ping();

    if ("PONG" !== reply) {
        redis.close();
        throw new Error("Redis PING failed");
    }

    const server: Bun.Server<undefined> = serve();

    await redis.subscribe(CHANNEL, (message: string): void => {

        if ("" === message) {
            return;
        }

        console.log(message);
        server.publish(WS_TOPIC, message);

    });

}
