// deps

    // externals
    import winston from "winston";

    // locals
    import LogsTransportConsole from "../../connectors/logs/Console";
    import LogsTransportFiles from "../../connectors/logs/Files";
    import LogsTransportRedis from "../../connectors/logs/Redis";
    import LogsSequelizeTransport from "../../connectors/logs/Sequelize";

// types & interfaces

    // externals
    import type ConfManager from "node-confmanager";
    import type ContainerPattern from "node-containerpattern";
    import type Transport from "winston-transport";

    // locals

    export interface iLogger {
        "critical": (content: string) => void,
        "error": (content: string) => void,
        "warning": (content: string) => void,
        "success": (content: string) => void,
        "info": (content: string) => void,
        "debug": (content: string) => void
    }

// private

    function _on (conf: ConfManager, key: string): boolean {

        return conf.has(key) && conf.get<boolean>(key);

    }

// module

export default function generateLogger (container: ContainerPattern): Promise<void> {

    const conf: ConfManager = container.get<ConfManager>("conf");
    const logLevel: string = conf.get<boolean>("debug") ? "debug" : "info";
    const logsDirectory: string = container.get<string>("logs-directory");
    const transports: Transport[] = [];
    let transportRedis: LogsTransportRedis | null = null;

    if (_on(conf, "logs.file.enable")) {

        transports.push(new LogsTransportFiles(logLevel, logsDirectory));

    }

    if (_on(conf, "logs.sql.enable")) {

        transports.push(new LogsSequelizeTransport(logLevel, container));

    }

    if (_on(conf, "logs.redis.enable")) {

        transportRedis = new LogsTransportRedis(logLevel, container);
        transports.push(transportRedis);

    }

    if (_on(conf, "logs.console.enable")) {

        transports.push(new LogsTransportConsole(logLevel));

    }

    const logger = winston.createLogger({

        "transports": transports,

        "levels": {
            "critical": 0,
            "error": 1,
            "warning": 2,
            "success": 3,
            "info": 4,
            "debug": 5
        }

    });

    winston.addColors({
        "critical": "bold red",
        "error": "red",
        "warning": "yellow",
        "success": "green",
        "info": "blue",
        "debug": "grey"
    });

    // A failed transport emits "error". With no listener, EventEmitter throws and the process
    // can exit 1, so a requested stop comes back up under the container restart policy.
    logger.on("error", (): void => {

        // listener only: the event must not become an uncaught exception

    });

    container.set("log", logger);

    container
        .skeleton("db-logs-type", "string")
        .limit("db-logs-type", [
            "unknown",
            "sql",
            "redis"
        ])
        .set("db-logs-type", "unknown")
        .document("db-logs-type", "Database that stores the logs available for reading");

    if (_on(conf, "logs.sql.enable")) {
        container.set("db-logs-type", "sql");
    }
    else if (_on(conf, "logs.redis.enable")) {
        container.set("db-logs-type", "redis");
    }

    return null === transportRedis ? Promise.resolve() : transportRedis.open();

}

export function closeLogs (container: ContainerPattern): void {

    if (container.has("redis-logs")) {
        container.get<LogsTransportRedis>("redis-logs").close();
    }

}
