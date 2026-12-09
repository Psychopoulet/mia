// deps

    // natives
    import { join } from "node:path";

    // externals
    import winston from "winston";
    import DailyRotateFile from "winston-daily-rotate-file";

// consts

    const TIMESTAMP_FORMAT = "YYYY-MM-DD HH:mm:ss";

// module

export default class LogsTransportFiles extends DailyRotateFile {

    public constructor (level: string, logsDirectory: string) {

        super({
            "level": level,
            "dirname": logsDirectory,
            "filename": "%DATE%.log",
            "datePattern": "YYYY-MM-DD",
            "maxFiles": "10d",
            "auditFile": join(logsDirectory, ".audit.json"),
            "format": winston.format.combine(
                winston.format.timestamp({
                    "format": TIMESTAMP_FORMAT
                }),
                winston.format.json()
            )
        });

    }

}
