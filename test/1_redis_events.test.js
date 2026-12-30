// deps

    // natives
    const { mkdir, mkdtemp, rm } = require("node:fs/promises");
    const { tmpdir } = require("node:os");
    const { join } = require("node:path");
    const { rejects, strictEqual } = require("node:assert");

    // externals
    const { RedisClient } = require("bun");
    const ContainerPattern = require("node-containerpattern");

    // locals
    const generateConf = require("../lib/src/init/generateConf.ts").default;
    const generateQueue = require("../lib/src/init/generateQueue.ts").default;
    const { closeQueue } = require("../lib/src/init/generateQueue.ts");

// consts

    const COMMANDS = [
        "connect",
        "ping",
        "close",
        "publish",
        "subscribe"
    ];

// private

    const originals = {};

    async function _container (directory) {

        await mkdir(directory, {
            "recursive": true
        });

        const container = new ContainerPattern();

        container.set("data-directory", directory);
        await generateConf(container);

        return container;

    }

    function _stubRedis (run, pingReply) {

        const calls = {
            "close": 0,
            "connect": 0,
            "ping": 0
        };
        const reply = "string" === typeof pingReply ? pingReply : "PONG";

        RedisClient.prototype.connect = () => {
            calls.connect += 1;
            return Promise.resolve();
        };
        RedisClient.prototype.ping = () => {
            calls.ping += 1;
            return Promise.resolve(reply);
        };
        RedisClient.prototype.close = () => {
            calls.close += 1;
        };
        RedisClient.prototype.publish = () => {
            return Promise.resolve(1);
        };
        RedisClient.prototype.subscribe = () => {
            return Promise.resolve();
        };

        return run(calls).finally(() => {

            COMMANDS.forEach((command) => {
                RedisClient.prototype[command] = originals[command];
            });

        });

    }

// tests

describe("redis events", () => {

    let root = "";

    beforeAll(async () => {

        COMMANDS.forEach((command) => {
            originals[command] = RedisClient.prototype[command];
        });
        root = await mkdtemp(join(tmpdir(), "mia-redis-events-"));

    });

    afterAll(async () => {

        await closeQueue();
        await rm(root, {
            "force": true,
            "recursive": true
        });

    });

    it("should fail when Redis is enabled without a host", async () => {

        const container = await _container(join(root, "missing"));

        container.get("conf").set("events.queue-type", "redis");

        await rejects(() => {
            return generateQueue(container);
        }, /Redis host is missing/);
        strictEqual(container.has("events-queue"), false);

        container.get("conf").set("events.redis.host", "   ");

        await rejects(() => {
            return generateQueue(container);
        }, /Redis host is empty/);
        strictEqual(container.has("events-queue"), false);

    });

    it("should connect, store, and close a stubbed client", async () => {

        const container = await _container(join(root, "on"));

        container.get("conf").set("events.queue-type", "redis");
        container.get("conf").set("events.redis.host", "redis");
        container.get("conf").set("events.redis.port", 6379);
        container.get("conf").set("events.redis.username", "default");
        container.get("conf").set("events.redis.password", "mia");
        container.get("conf").set("events.redis.db", 0);
        container.get("conf").set("events.redis.tls", true);
        container.set("plugins-manager", {
            "socketMiddleware": () => {
                return undefined;
            }
        });

        await _stubRedis(async (calls) => {

            await generateQueue(container);

            strictEqual(calls.connect, 1);
            strictEqual(calls.ping, 1);
            strictEqual("function" === typeof container.get("events-queue").publish, true);
            strictEqual("function" === typeof container.get("events-queue").subscribe, true);

            await closeQueue();
            strictEqual(calls.close, 1);

        });

    });

    it("should fail when Redis PING does not answer PONG", async () => {

        const container = await _container(join(root, "ping"));

        container.get("conf").set("events.queue-type", "redis");
        container.get("conf").set("events.redis.host", "redis");
        container.set("plugins-manager", {
            "socketMiddleware": () => {
                return undefined;
            }
        });

        await _stubRedis(async (calls) => {

            await rejects(() => {
                return generateQueue(container);
            }, /Redis PING failed/);
            strictEqual(calls.connect, 1);
            strictEqual(calls.ping, 1);
            strictEqual(calls.close, 1);
            strictEqual(container.has("events-queue"), false);

        }, "NOPE");

    });

});
