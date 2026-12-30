/*
    eslint-disable n/no-process-env
*/

// deps

    // natives
    import { join } from "node:path";
    import { randomBytes } from "node:crypto";
    import { readFile, writeFile } from "node:fs/promises";

    // externals
    import ConfManager from "node-confmanager";
    import { isFile } from "node-pluginsmanager-plugin";

// types & interfaces

    // externals
    import type ContainerPattern from "node-containerpattern";

// module

export default function generateConf (container: ContainerPattern): Promise<void> {

    const confManager: ConfManager = new ConfManager();

        container
            .set("conf", confManager)
            .document("conf", "The application's configuration (instance of 'node-confmanager' package)");

        confManager
            .skeleton("port", "integer")
            .document("port", "The application's port")
            .skeleton("debug", "boolean")
            .document("debug", "The application's debug mode")
            .skeleton("auth-access-token", "string")
            .document("auth-access-token", "The application's access token")
            .skeleton("database-uri", "string")
            .document("database-uri", "URI of the application database (postgres://, postgresql:// or sqlite://). Empty or unset uses local SQLite.")
            .skeleton("tray-enable", "boolean")
            .document("tray-enable", "Show the system tray icon");

        confManager
            .skeleton("socket-url", "string")
            .document("socket-url", "The application's socket url");

        confManager
            .skeleton("logs", "object")
            .document("logs", "Log transports")

                .skeleton("logs.file", "object")
                .document("logs.file", "Daily file log transport")
                    .skeleton("logs.file.enable", "boolean")
                    .document("logs.file.enable", "Write logs to the daily file")

                .skeleton("logs.sql", "object")
                .document("logs.sql", "Application database log transport")
                    .skeleton("logs.sql.enable", "boolean")
                    .document("logs.sql.enable", "Write logs to the application database")

                .skeleton("logs.console", "object")
                .document("logs.console", "Console log transport")
                    .skeleton("logs.console.enable", "boolean")
                    .document("logs.console.enable", "Write logs to the console")

                .skeleton("logs.redis", "object")
                .document("logs.redis", "Redis log transport")
                    .skeleton("logs.redis.enable", "boolean")
                    .document("logs.redis.enable", "Write logs to Redis")
                    .skeleton("logs.redis.host", "string")
                    .document("logs.redis.host", "Redis host")
                    .skeleton("logs.redis.port", "integer")
                    .document("logs.redis.port", "Redis port")
                    .skeleton("logs.redis.username", "string")
                    .document("logs.redis.username", "Redis username")
                    .skeleton("logs.redis.password", "string")
                    .document("logs.redis.password", "Redis password")
                    .skeleton("logs.redis.db", "integer")
                    .document("logs.redis.db", "Redis database index")
                    .skeleton("logs.redis.tls", "boolean")
                    .document("logs.redis.tls", "Use TLS for the Redis connection");

        confManager
            .skeleton("events", "object")
            .document("events", "Event transports")

                .skeleton("events.queue-type", "string")
                .limit("events.queue-type", [
                    "websocket",
                    "kafka",
                    "redis",
                    "none"
                ])
                .document("events.queue-type", "Event queue type: websocket, kafka, redis, or none")

                .skeleton("events.kafka", "object")
                .document("events.kafka", "Kafka event transport")
                    .skeleton("events.kafka.brokers", "string")
                    .document("events.kafka.brokers", "Kafka broker list")
                    .skeleton("events.kafka.client-id", "string")
                    .document("events.kafka.client-id", "Kafka client identifier")
                    .skeleton("events.kafka.tls", "boolean")
                    .document("events.kafka.tls", "Use TLS for the Kafka connection")

                .skeleton("events.redis", "object")
                .document("events.redis", "Redis event transport")
                    .skeleton("events.redis.host", "string")
                    .document("events.redis.host", "Redis host")
                    .skeleton("events.redis.port", "integer")
                    .document("events.redis.port", "Redis port")
                    .skeleton("events.redis.username", "string")
                    .document("events.redis.username", "Redis username")
                    .skeleton("events.redis.password", "string")
                    .document("events.redis.password", "Redis password")
                    .skeleton("events.redis.db", "integer")
                    .document("events.redis.db", "Redis database index")
                    .skeleton("events.redis.tls", "boolean")
                    .document("events.redis.tls", "Use TLS for the Redis connection");

    const envFile: string = join(container.get<string>("data-directory"), ".env");

    // generate server key
    return Promise.resolve().then(async (): Promise<void> => {

        // if server key file is already set, return
        if (await isFile(envFile)) {
            return Promise.resolve();
        }

        // if server key file does not exist, create it

        const accessToken: string = randomBytes(64).toString("hex");
        return writeFile(envFile, "AUTH-ACCESS-TOKEN=" + accessToken, "utf-8");

    // load conf
    }).then((): Promise<void> => {

        return confManager.load({
            "loadConsole": true,
            "loadEnv": true,
            "loadEnvFile": join(container.get<string>("data-directory"), ".env")
        });

    // default values
     }).then(async (): Promise<void> => {

        if (!confManager.has("port")) {
            confManager.set("port", 8000);
        }

        if (!confManager.has("debug")) {
            confManager.set("debug", true);
        }

        if (!confManager.has("tray-enable")) {
            confManager.set("tray-enable", false);
        }

        if (!confManager.has("socket-url")) {
            confManager.set("socket-url", "(\"https:\" === window.location.protocol ? \"wss:\" : \"ws:\") + \"//\" + window.location.host");
        }

        if (!confManager.has("logs.console.enable")) {
            confManager.set("logs.console.enable", confManager.get<boolean>("debug"));
        }

        if (!confManager.has("logs.file.enable")) {
            confManager.set("logs.file.enable", false);
        }

        if (!confManager.has("logs.sql.enable")) {
            confManager.set("logs.sql.enable", true);
        }

        if (!confManager.has("logs.redis.enable")) {
            confManager.set("logs.redis.enable", false);
        }

        if (!confManager.has("events.queue-type")) {
            confManager.set("events.queue-type", "websocket");
        }

        if (!confManager.get<boolean>("debug")) {
            process.env.NODE_ENV = "production";
        }

        if (!confManager.has("auth-access-token")) {

            const accessToken: string = randomBytes(64).toString("hex");

            await writeFile(envFile, await readFile(envFile, "utf-8") + `\nAUTH-ACCESS-TOKEN=${accessToken}`, "utf-8");
            confManager.set("auth-access-token", accessToken);

        }

    });

}
