// deps

    // externals
    import { RedisClient } from "bun"; // runtime builtin, not an npm dependency
    import Transport from "winston-transport";

// types & interfaces

    // externals
    import type ConfManager from "node-confmanager";
    import type ContainerPattern from "node-containerpattern";

    // locals

    interface iLogInfo {
        [key: string]: unknown;
        "level"?: unknown;
        "message"?: unknown;
        "timestamp"?: unknown;
    }

    export interface iRedisLogRow {
        "id": number;
        "level": string;
        "message": string;
        "timestamp": Date;
        "meta": object | null;
    }

    export interface iRedisLogsConnection {
        "host": string;
        "port"?: number;
        "username"?: string;
        "password"?: string;
        "db"?: number;
        "tls"?: boolean;
    }

    // commands the transport and the reader share; an in-memory client can stand in for RedisClient
    export interface iRedisLogsClient {
        "connect"?: () => Promise<void>;
        "close": () => void;
        "ping": () => Promise<string>;
        "incr": (key: string) => Promise<number>;
        "set": (key: string, value: string) => Promise<unknown>;
        "mget": (...keys: string[]) => Promise<Array<string | null>>;
        "del": (...keys: string[]) => Promise<number>;
        "zadd": (key: string, score: number, member: string) => Promise<number>;
        "zrem": (key: string, member: string, ...members: string[]) => Promise<number>;
        "zrange": (key: string, start: number, stop: number, withscores: "WITHSCORES") => Promise<Array<[string, number]>>;
        "zrangebyscore": (key: string, min: number, max: number) => Promise<string[]>;
    }

    export interface iRedisLogsReader {
        "countInRange": (from: Date, to: Date, level?: string) => Promise<number>;
        "findInRange": (from: Date, to: Date, level?: string, limit?: number) => Promise<iRedisLogRow[]>;
        "destroyInRange": (from: Date, to: Date) => Promise<number>;
        "getLogsLimits": () => Promise<{
            "oldest": Date;
            "newest": Date;
        }>;
    }

    export interface iRedisLogs {
        "transport": Transport;
        "reader": iRedisLogsReader;
        "open": () => Promise<void>;
        "close": () => void;
    }

// consts

    const ID_KEY: string = "logs:id";
    const TIME_KEY: string = "logs:time";
    const ROW_PREFIX: string = "logs:row:";

    // equal scores are ordered by member, so the id is padded to keep numeric order
    const MEMBER_WIDTH: number = 16;
    const CONTAINER_KEY: string = "redis-logs";

// private

    function _member (id: number): string {

        return String(id).padStart(MEMBER_WIDTH, "0");

    }

    function _rowKey (member: string): string {

        return ROW_PREFIX + String(Number(member));

    }

    function _isRecord (value: unknown): value is Record<string, unknown> {

        return "object" === typeof value && null !== value && !Array.isArray(value);

    }

    function _parseRow (raw: string): iRedisLogRow {

        const parsed: unknown = JSON.parse(raw);

        if (!_isRecord(parsed) || "number" !== typeof parsed.id || "string" !== typeof parsed.level || "string" !== typeof parsed.message || "string" !== typeof parsed.timestamp) {
            throw new TypeError("Invalid Redis log row");
        }

        const timestamp: Date = new Date(parsed.timestamp);

        if (Number.isNaN(timestamp.getTime())) {
            throw new RangeError("Invalid \"timestamp\" log timestamp");
        }

        return {
            "id": parsed.id,
            "level": parsed.level,
            "message": parsed.message,
            "timestamp": timestamp,
            "meta": "object" === typeof parsed.meta && null !== parsed.meta ? parsed.meta : null
        };

    }

    function _timestamp (raw: unknown): Date {

        if (raw instanceof Date && !Number.isNaN(raw.getTime())) {
            return raw;
        }

        if ("string" === typeof raw || "number" === typeof raw) {

            const parsed: Date = new Date(raw);

            if (!Number.isNaN(parsed.getTime())) {
                return parsed;
            }

        }

        return new Date();

    }

    function _write (client: iRedisLogsClient, info: iLogInfo): Promise<number> {

        const { level, message, "timestamp": rawTimestamp, ...meta } = info;
        const timestamp: Date = _timestamp(rawTimestamp);

        return client.incr(ID_KEY).then((id: number): Promise<number> => {

            return client.set(ROW_PREFIX + String(id), JSON.stringify({
                "id": id,
                "level": String(level),
                "message": String(message),
                "timestamp": timestamp.toISOString(),
                "meta": 0 < Object.keys(meta).length ? meta : null
            })).then((): Promise<number> => {

                return client.zadd(TIME_KEY, timestamp.getTime(), _member(id));

            });

        });

    }

    class RedisLogsTransport extends Transport {

        readonly #client: iRedisLogsClient;

        public constructor (client: iRedisLogsClient, level?: string) {

            super("string" === typeof level ? { "level": level } : {});

            this.#client = client;

        }

        public log (info: iLogInfo, callback: () => void): void {

            _write(this.#client, info).then((): void => {

                this.emit("logged", info);
                callback();

            }).catch((err: Error): void => {

                this.emit("error", err);
                callback();

            });

        }

    }

    function _members (client: iRedisLogsClient, from: Date, to: Date): Promise<string[]> {

        return client.zrangebyscore(TIME_KEY, from.getTime(), to.getTime());

    }

    function _rows (client: iRedisLogsClient, members: string[]): Promise<iRedisLogRow[]> {

        if (0 === members.length) {
            return Promise.resolve([]);
        }

        return client.mget(...members.map(_rowKey)).then((raws: Array<string | null>): iRedisLogRow[] => {

            const rows: iRedisLogRow[] = [];

            raws.forEach((raw: string | null): void => {

                if (null !== raw) {
                    rows.push(_parseRow(raw));
                }

            });

            return rows;

        });

    }

    function _selected (rows: iRedisLogRow[], level?: string): iRedisLogRow[] {

        if ("string" !== typeof level || "" === level) {
            return rows;
        }

        return rows.filter((row: iRedisLogRow): boolean => {

            return row.level === level;

        });

    }

    function _limited (rows: iRedisLogRow[], limit?: number): iRedisLogRow[] {

        if ("number" === typeof limit && Number.isInteger(limit) && 0 < limit) {
            return rows.slice(0, limit);
        }

        return rows;

    }

    function _countInRange (client: iRedisLogsClient, from: Date, to: Date, level?: string): Promise<number> {

        return _members(client, from, to).then((members: string[]): Promise<iRedisLogRow[]> => {

            return _rows(client, members);

        }).then((rows: iRedisLogRow[]): number => {

            return _selected(rows, level).length;

        });

    }

    function _findInRange (client: iRedisLogsClient, from: Date, to: Date, level?: string, limit?: number): Promise<iRedisLogRow[]> {

        return _members(client, from, to).then((members: string[]): Promise<iRedisLogRow[]> => {

            return _rows(client, members);

        }).then((rows: iRedisLogRow[]): iRedisLogRow[] => {

            return _limited(_selected(rows, level), limit);

        });

    }

    function _destroyInRange (client: iRedisLogsClient, from: Date, to: Date): Promise<number> {

        return _members(client, from, to).then((members: string[]): Promise<number> => {

            if (0 === members.length) {
                return Promise.resolve(0);
            }

            const [ member, ...rest ]: string[] = members;

            return client.del(...members.map(_rowKey)).then((): Promise<number> => {

                return client.zrem(TIME_KEY, member, ...rest);

            });

        });

    }

    function _score (entries: Array<[string, number]>): number {

        if (0 === entries.length) {
            throw new RangeError("No logs found");
        }

        const score: number = Number(entries[0][1]);

        if (Number.isNaN(score)) {
            throw new RangeError("No logs found");
        }

        return score;

    }

    function _getLogsLimits (client: iRedisLogsClient): Promise<{
        "oldest": Date;
        "newest": Date;
    }> {

        return client.zrange(TIME_KEY, 0, 0, "WITHSCORES").then((oldest: Array<[string, number]>): Promise<{
            "oldest": Date;
            "newest": Date;
        }> => {

            return client.zrange(TIME_KEY, -1, -1, "WITHSCORES").then((newest: Array<[string, number]>): {
                "oldest": Date;
                "newest": Date;
            } => {

                return {
                    "oldest": new Date(_score(oldest)),
                    "newest": new Date(_score(newest))
                };

            });

        });

    }

    function _reader (client: iRedisLogsClient): iRedisLogsReader {

        return {
            "countInRange": (from: Date, to: Date, level?: string): Promise<number> => {

                return _countInRange(client, from, to, level);

            },
            "findInRange": (from: Date, to: Date, level?: string, limit?: number): Promise<iRedisLogRow[]> => {

                return _findInRange(client, from, to, level, limit);

            },
            "destroyInRange": (from: Date, to: Date): Promise<number> => {

                return _destroyInRange(client, from, to);

            },
            "getLogsLimits": (): Promise<{
                "oldest": Date;
                "newest": Date;
            }> => {

                return _getLogsLimits(client);

            }
        };

    }

    function _open (client: iRedisLogsClient): Promise<void> {

        const connected: Promise<void> = "function" === typeof client.connect ? client.connect() : Promise.resolve();

        return connected.then((): Promise<string> => {

            return client.ping();

        }).then((reply: string): void => {

            if ("PONG" !== reply) {
                throw new Error("Redis PING failed");
            }

        });

    }

    function _redisEndpoint (connection: iRedisLogsConnection, host: string): URL {

        const url: URL = new URL("redis://placeholder");

        url.protocol = true === connection.tls ? "rediss:" : "redis:";
        url.hostname = host;

        if ("number" === typeof connection.port) {
            url.port = String(connection.port);
        }

        if ("number" === typeof connection.db) {
            url.pathname = "/" + String(connection.db);
        }

        return url;

    }

    function _redisAuth (url: URL, connection: iRedisLogsConnection): void {

        if ("string" === typeof connection.username && "" !== connection.username) {
            url.username = connection.username;
        }

        if ("string" === typeof connection.password) {
            url.password = connection.password;
        }

    }

    function _redisUrl (connection: iRedisLogsConnection): string {

        const host: string = connection.host.trim();

        if ("" === host) {
            throw new TypeError("Redis host is empty");
        }

        const url: URL = _redisEndpoint(connection, host);

        _redisAuth(url, connection);

        return url.toString();

    }

    function _on (conf: ConfManager, key: string): boolean {

        return conf.has(key) && conf.get<boolean>(key);

    }

    function _host (conf: ConfManager): string {

        if (!conf.has("logs.redis.host")) {
            return "";
        }

        const host: unknown = conf.get("logs.redis.host");

        return "string" === typeof host ? host.trim() : "";

    }

    function _connection (conf: ConfManager, host: string): iRedisLogsConnection {

        const connection: iRedisLogsConnection = {
            "host": host
        };

        if (conf.has("logs.redis.port")) {
            connection.port = conf.get<number>("logs.redis.port");
        }

        if (conf.has("logs.redis.username")) {
            connection.username = conf.get<string>("logs.redis.username");
        }

        if (conf.has("logs.redis.password")) {
            connection.password = conf.get<string>("logs.redis.password");
        }

        if (conf.has("logs.redis.db")) {
            connection.db = conf.get<number>("logs.redis.db");
        }

        if (conf.has("logs.redis.tls")) {
            connection.tls = conf.get<boolean>("logs.redis.tls");
        }

        return connection;

    }

    function _stored (container: ContainerPattern): iRedisLogs | null {

        if (!container.has(CONTAINER_KEY)) {
            return null;
        }

        return container.get<iRedisLogs>(CONTAINER_KEY);

    }

// module

export function createRedisLogs (client: iRedisLogsClient, level?: string): iRedisLogs {

    return {
        "transport": new RedisLogsTransport(client, level),
        "reader": _reader(client),
        "open": (): Promise<void> => {

            return _open(client);

        },
        "close": (): void => {

            client.close();

        }
    };

}

export function createRedisLogsClient (connection: iRedisLogsConnection): RedisClient {

    return new RedisClient(_redisUrl(connection), {
        "autoReconnect": false
    });

}

export function mountRedisLogs (container: ContainerPattern, conf: ConfManager, level: string): Transport | null {

    const host: string = _host(conf);

    if (!_on(conf, "logs.redis.enable") || "" === host) {
        return null;
    }

    const logs: iRedisLogs = createRedisLogs(createRedisLogsClient(_connection(conf, host)), level);

    container.set(CONTAINER_KEY, logs);

    return logs.transport;

}

export function openRedisLogs (container: ContainerPattern): Promise<void> {

    const logs: iRedisLogs | null = _stored(container);

    if (null === logs) {
        return Promise.resolve();
    }

    return logs.open().catch((err: Error): never => {

        logs.close();
        container.delete(CONTAINER_KEY);
        throw err;

    });

}

export function closeRedisLogs (container: ContainerPattern): void {

    const logs: iRedisLogs | null = _stored(container);

    if (null !== logs) {
        logs.close();
    }

}
