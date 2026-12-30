// deps

    // externals
    import { RedisClient } from "bun"; // runtime builtin, not an npm dependency

// types & interfaces

    // externals
    import type ConfManager from "node-confmanager";
    import type ContainerPattern from "node-containerpattern";

    // locals

    interface iRedisConnection {
        "host": string;
        "port"?: number;
        "username"?: string;
        "password"?: string;
        "db"?: number;
        "tls"?: boolean;
    }

// private

    let _client: RedisClient | null = null;

    function _host (conf: ConfManager): string {

        if (!conf.has("events.redis.host")) {
            throw new Error("Redis host is missing");
        }

        const host: unknown = conf.get("events.redis.host");

        return "string" === typeof host ? host.trim() : "";

    }

    function _connection (conf: ConfManager, host: string): iRedisConnection {

        const connection: iRedisConnection = {
            "host": host
        };

        if (conf.has("events.redis.port")) {
            connection.port = conf.get<number>("events.redis.port");
        }

        if (conf.has("events.redis.username")) {
            connection.username = conf.get<string>("events.redis.username");
        }

        if (conf.has("events.redis.password")) {
            connection.password = conf.get<string>("events.redis.password");
        }

        if (conf.has("events.redis.db")) {
            connection.db = conf.get<number>("events.redis.db");
        }

        if (conf.has("events.redis.tls")) {
            connection.tls = conf.get<boolean>("events.redis.tls");
        }

        return connection;

    }

    function _redisUrl (connection: iRedisConnection): string {

        if ("" === connection.host) {
            throw new Error("Redis host is empty");
        }

        const url: URL = new URL("redis://placeholder");

        url.protocol = true === connection.tls ? "rediss:" : "redis:";
        url.hostname = connection.host;

        if ("number" === typeof connection.port) {
            url.port = String(connection.port);
        }

        if ("number" === typeof connection.db) {
            url.pathname = "/" + String(connection.db);
        }

        if ("string" === typeof connection.username && "" !== connection.username) {
            url.username = connection.username;
        }

        if ("string" === typeof connection.password) {
            url.password = connection.password;
        }

        return url.toString();

    }

// module

export default async function generateQueue (container: ContainerPattern): Promise<void> {

    const conf: ConfManager = container.get<ConfManager>("conf");
    const client: RedisClient = new RedisClient(_redisUrl(_connection(conf, _host(conf))), {
        "autoReconnect": false
    });

    await client.connect();

    const reply: string = await client.ping();

    if ("PONG" !== reply) {
        client.close();
        throw new Error("Redis PING failed");
    }

    _client = client;
    container.set("events-queue", client);

    return Promise.resolve();

}

export function closeQueue (): Promise<void> {

    if (null === _client) {
        return Promise.resolve();
    }

    const client: RedisClient = _client;

    _client = null;
    client.close();

    return Promise.resolve();

}
