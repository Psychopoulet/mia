// deps

    // externals
    import winston from "winston";

// consts

    const TIMESTAMP_FORMAT = "YYYY-MM-DD HH:mm:ss";

// module

export default class LogsTransportConsole extends winston.transports.Console {

    public constructor (level: string) {

        super({
            "level": level,
            "format": winston.format.combine(
                winston.format.timestamp({
                    "format": TIMESTAMP_FORMAT
                }),
                winston.format.colorize({
                    "level": true
                }),
                winston.format.printf(({ "level": lineLevel, message, timestamp }): string => {
                    return String(timestamp) + " " + String(lineLevel) + ": " + String(message);
                })
            )
        });

    }

}
