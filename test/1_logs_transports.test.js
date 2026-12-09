// deps

    // natives
    const { rejects, strictEqual } = require("node:assert");

    // externals
    const { RedisClient } = require("bun");
    const ContainerPattern = require("node-containerpattern");

    // locals
    const LogsTransportRedis = require("../lib/src/connectors/logs/Redis.ts").default;
    const LogsSequelizeTransport = require("../lib/src/connectors/logs/Sequelize.ts").default;

// consts

    const COMMANDS = [
        "connect",
        "close",
        "ping",
        "incr",
        "set",
        "mget",
        "del",
        "zadd",
        "zrem",
        "zrange",
        "zrangebyscore"
    ];

    const FROM = new Date("2026-01-01T00:00:00Z");
    const TO = new Date("2100-01-01T00:00:00Z");

// private

    const originals = {};
    const values = new Map();
    let scores = [];

    function _sorted () {

        return [ ...scores ].sort((left, right) => {
            return left.score - right.score || left.member.localeCompare(right.member);
        });

    }

    // in-memory stand-in for the Redis commands the transport and the reader use
    const fake = {
        "connect": () => {
            return Promise.resolve();
        },
        "close": () => {
            // nothing to release
        },
        "ping": () => {
            return Promise.resolve("PONG");
        },
        "incr": (key) => {
            values.set(key, String(Number(values.get(key) ?? 0) + 1));
            return Promise.resolve(Number(values.get(key)));
        },
        "set": (key, value) => {
            values.set(key, value);
            return Promise.resolve("OK");
        },
        "mget": (...keys) => {
            return Promise.resolve(keys.map((key) => {
                return values.get(key) ?? null;
            }));
        },
        "del": (...keys) => {
            return Promise.resolve(keys.filter((key) => {
                return values.delete(key);
            }).length);
        },
        "zadd": (key, score, member) => {
            scores.push({
                "member": member,
                "score": score
            });
            return Promise.resolve(1);
        },
        "zrem": (key, ...members) => {
            const before = scores.length;

            scores = scores.filter((entry) => {
                return !members.includes(entry.member);
            });
            return Promise.resolve(before - scores.length);
        },
        "zrange": (key, start, stop) => {
            const sorted = _sorted();
            const first = 0 > start ? sorted.length + start : start;
            const last = 0 > stop ? sorted.length + stop : stop;

            return Promise.resolve(sorted.slice(first, last + 1).map((entry) => {
                return [ entry.member, entry.score ];
            }));
        },
        "zrangebyscore": (key, min, max) => {
            return Promise.resolve(_sorted().filter((entry) => {
                return entry.score >= min && entry.score <= max;
            }).map((entry) => {
                return entry.member;
            }));
        }
    };

    function _container (settings) {

        const container = new ContainerPattern();

        container.set("conf", {
            "has": (key) => {
                return Object.hasOwn(settings, key);
            },
            "get": (key) => {
                return settings[key];
            }
        });

        return container;

    }

    function _redis (settings) {

        const container = _container({
            "logs.redis.host": "127.0.0.1",
            ...settings
        });

        return {
            "container": container,
            "transport": new LogsTransportRedis("debug", container)
        };

    }

    function _log (transport, info) {

        return new Promise((resolve) => {
            transport.log(info, resolve);
        });

    }

    function _swap (key, stub, run) {

        const original = fake[key];

        RedisClient.prototype[key] = stub;

        return run().finally(() => {
            RedisClient.prototype[key] = original;
        });

    }

// tests

describe("log transports", () => {

    beforeAll(() => {

        COMMANDS.forEach((command) => {
            originals[command] = RedisClient.prototype[command];
            RedisClient.prototype[command] = fake[command];
        });

    });

    afterAll(() => {

        COMMANDS.forEach((command) => {
            RedisClient.prototype[command] = originals[command];
        });

    });

    beforeEach(() => {

        values.clear();
        scores = [];

    });

    it("should skip the SQL write when the container has no database", async () => {

        const transport = new LogsSequelizeTransport("info", new ContainerPattern());

        await _log(transport, {
            "level": "info",
            "message": "no database"
        });

    });

    it("should write Redis logs and read them by range, level, and limit", async () => {

        const { container, transport } = _redis({
            "logs.redis.db": 2,
            "logs.redis.password": "secret",
            "logs.redis.port": 6379,
            "logs.redis.tls": true,
            "logs.redis.username": "user"
        });
        let logged = 0;

        transport.on("logged", () => {
            logged += 1;
        });

        strictEqual(container.get("redis-logs"), transport);
        await transport.open();
        await _log(transport, {
            "extra": 1,
            "level": "info",
            "message": "dated",
            "timestamp": new Date("2026-02-01T00:00:00Z")
        });
        await _log(transport, {
            "level": "error",
            "message": "text",
            "timestamp": "2026-03-01T00:00:00Z"
        });
        await _log(transport, {
            "level": "info",
            "message": "numeric",
            "timestamp": Date.parse("2026-04-01T00:00:00Z")
        });
        await _log(transport, {
            "level": "info",
            "message": "invalid",
            "timestamp": "not-a-date"
        });
        strictEqual(logged, 4);

        const { reader } = transport;

        strictEqual(await reader.countInRange(FROM, TO), 4);
        strictEqual(await reader.countInRange(FROM, TO, "error"), 1);
        strictEqual((await reader.findInRange(FROM, TO, "", 2)).length, 2);

        const [ first ] = await reader.findInRange(FROM, TO, "info", 1);

        strictEqual(first.message, "dated");
        strictEqual(first.meta.extra, 1);
        strictEqual((await reader.findInRange(FROM, TO, "error"))[0].meta, null);
        strictEqual((await reader.getLogsLimits()).oldest.toISOString(), "2026-02-01T00:00:00.000Z");
        strictEqual(await reader.destroyInRange(FROM, TO), 4);
        strictEqual(await reader.destroyInRange(FROM, TO), 0);
        strictEqual(await reader.countInRange(FROM, TO), 0);
        await rejects(() => {
            return reader.getLogsLimits();
        }, /No logs found/);

        transport.close();

    });

    it("should skip missing Redis rows and reject invalid ones", async () => {

        const { reader } = _redis({}).transport;

        await fake.zadd("logs:time", 1, "0000000000000001");
        strictEqual(await reader.countInRange(new Date(0), new Date(2)), 0);

        values.set("logs:row:1", JSON.stringify({
            "id": 1
        }));
        await rejects(() => {
            return reader.findInRange(new Date(0), new Date(2));
        }, /Invalid Redis log row/);

        values.set("logs:row:1", JSON.stringify({
            "id": 1,
            "level": "info",
            "message": "bad",
            "timestamp": "not-a-date"
        }));
        await rejects(() => {
            return reader.findInRange(new Date(0), new Date(2));
        }, /Invalid "timestamp" log timestamp/);

        await rejects(() => {
            return _swap("zrange", () => {
                return Promise.resolve([ [ "0000000000000001", "nope" ] ]);
            }, () => {
                return reader.getLogsLimits();
            });
        }, /No logs found/);

    });

    it("should drop the Redis store when PING does not answer PONG", async () => {

        const { container, transport } = _redis({});

        await rejects(() => {
            return _swap("ping", () => {
                return Promise.resolve("NOPE");
            }, () => {
                return transport.open();
            });
        }, /Redis PING failed/);
        strictEqual(container.has("redis-logs"), false);

    });

    it("should emit an error when a Redis write fails", async () => {

        const { transport } = _redis({});
        let failed = null;

        transport.on("error", (err) => {
            failed = err;
        });

        await _swap("incr", () => {
            return Promise.reject(new Error("write failed"));
        }, () => {
            return _log(transport, {
                "level": "info",
                "message": "lost"
            });
        });
        strictEqual(failed.message, "write failed");

    });

    it("should create no Redis client without a usable host", async () => {

        [
            {},
            {
                "logs.redis.host": 42
            }
        ].forEach((settings) => {

            const container = _container(settings);
            const transport = new LogsTransportRedis("info", container);

            strictEqual(transport.reader, null);
            strictEqual(container.has("redis-logs"), false);
            transport.close();

        });

        const transport = new LogsTransportRedis("info", _container({}));

        await transport.open();
        await _log(transport, {
            "level": "info",
            "message": "ignored"
        });

    });

});
