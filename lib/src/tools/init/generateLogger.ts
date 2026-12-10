// deps

    // externals
    import winston from "winston";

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

    interface TransportsWithActions {
        "open": () => Promise<void>,
        "close": () => Promise<void>
    }

// private

    function _on (conf: ConfManager, key: string): boolean {

        return conf.has(key) && conf.get<boolean>(key);

    }

    const _transportsWithActions: TransportsWithActions[] = [];

// module

export default async function generateLogger (container: ContainerPattern): Promise<void> {

    const conf: ConfManager = container.get<ConfManager>("conf");
    const logLevel: string = conf.get<boolean>("debug") ? "debug" : "info";
    const logsDirectory: string = container.get<string>("logs-directory");
    const transports: Transport[] = [];

    const transportsWithActions: TransportsWithActions[] = []; // only allow close operations to be performed on opened transports

    if (_on(conf, "logs.file.enable")) {

        const LogsTransportFiles = (await import("../../connectors/logs/Files")).default;

        transports.push(new LogsTransportFiles(logLevel, logsDirectory));

    }

    if (_on(conf, "logs.sql.enable")) {

        const LogsSequelizeTransport = (await import("../../connectors/logs/Sequelize")).default;

        transports.push(new LogsSequelizeTransport(logLevel, container));

    }

    if (_on(conf, "logs.redis.enable")) {

        const LogsTransportRedis = (await import("../../connectors/logs/Redis")).default;

        const transportRedis = new LogsTransportRedis(logLevel, container);

        transportsWithActions.push({
            "open": (): Promise<void> => {
                return transportRedis.open();
            },
            "close": (): Promise<void> => {
                transportRedis.close();
                return Promise.resolve();
            }
        });

        transports.push(transportRedis);

    }

    if (_on(conf, "logs.console.enable")) {

        const LogsTransportConsole = (await import("../../connectors/logs/Console")).default;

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

    return Promise.all(transportsWithActions.map((transport: TransportsWithActions): Promise<void> => {
        return transport.open();
    })).then((): void => {

        _transportsWithActions.length = 0;

        transportsWithActions.forEach((transport: TransportsWithActions): void => {
            _transportsWithActions.push(transport);
        });

    });

}

export function closeLogs (): Promise<void> {

    return Promise.all(_transportsWithActions.map((transport: TransportsWithActions): Promise<void> => {
        return transport.close();
    })).then((): void => {

        _transportsWithActions.length = 0;

    });

}
