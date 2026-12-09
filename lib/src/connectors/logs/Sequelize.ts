// deps

    // externals
    import winston from "winston";
    import Transport from "winston-transport";

    // locals
    import Log from "../../tools/models/Log";

// types & interfaces

    // externals
    import type ContainerPattern from "node-containerpattern";

    // locals

    interface iLogInfo {
        [key: string]: unknown;
        "level"?: unknown;
        "message"?: unknown;
        "timestamp"?: unknown;
    }

// consts

    const TIMESTAMP_FORMAT = "YYYY-MM-DD HH:mm:ss";

// module

export default class LogsSequelizeTransport extends Transport {

    readonly #container: ContainerPattern;

    public constructor (level: string, container: ContainerPattern) {

        super({
            "level": level,
            "format": winston.format.timestamp({
                "format": TIMESTAMP_FORMAT
            })
        });

        this.#container = container;

    }

    public log (info: iLogInfo, callback: () => void): void {

        if (!this.#container.has("database")) {
            callback();
            return;
        }

        const { level, message, "timestamp": rawTimestamp, ...meta } = info;

        let timestamp: Date = new Date();

        if (rawTimestamp instanceof Date) {
            timestamp = rawTimestamp;
        }
        else if ("string" === typeof rawTimestamp || "number" === typeof rawTimestamp) {
            timestamp = new Date(rawTimestamp);
        }

        Log.create({
            "level": String(level),
            "message": String(message),
            "timestamp": Number.isNaN(timestamp.getTime()) ? new Date() : timestamp,
            "meta": 0 < Object.keys(meta).length ? meta : null
        }).then((): void => {

            this.emit("logged", info);
            callback();

        }).catch((err: Error): void => {

            // never log through Winston here: that would recurse into this transport
            this.emit("error", err);
            callback();

        });

    }

}
