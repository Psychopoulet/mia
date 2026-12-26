// deps

    // natives
    const { mkdir, mkdtemp, rm } = require("node:fs/promises");
    const { tmpdir } = require("node:os");
    const { join } = require("node:path");
    const { rejects, strictEqual } = require("node:assert");

    // externals
    const ContainerPattern = require("node-containerpattern");
    const kafkajs = require("kafkajs");

    // locals
    const generateConf = require("../lib/src/tools/init/generateConf.ts").default;
    const generateQueue = require("../lib/src/tools/init/generateQueue.ts").default;
    const { closeQueue } = require("../lib/src/tools/init/generateQueue.ts");

// private

    async function _container (directory) {

        await mkdir(directory, {
            "recursive": true
        });

        const container = new ContainerPattern();

        container.set("data-directory", directory);
        await generateConf(container);

        return container;

    }

    function _stubKafka (run) {

        const Original = kafkajs.Kafka;
        const calls = {
            "config": null,
            "connect": 0,
            "disconnect": 0
        };

        kafkajs.Kafka = function Kafka (config) {

            calls.config = config;

            return {
                "producer": () => {
                    return {
                        "connect": () => {
                            calls.connect += 1;
                            return Promise.resolve();
                        },
                        "disconnect": () => {
                            calls.disconnect += 1;
                            return Promise.resolve();
                        },
                        "send": () => {
                            return Promise.resolve();
                        },
                        "sendBatch": () => {
                            return Promise.resolve();
                        }
                    };
                }
            };

        };

        return run(calls).finally(() => {
            kafkajs.Kafka = Original;
        });

    }

// tests

describe("kafka events", () => {

    let root = "";

    beforeAll(async () => {
        root = await mkdtemp(join(tmpdir(), "mia-kafka-"));
    });

    afterAll(async () => {

        await closeQueue();
        await rm(root, {
            "force": true,
            "recursive": true
        });

    });

    it("should leave Kafka closed when events.queue-type is none", async () => {

        const container = await _container(join(root, "off"));

        container.get("conf").set("events.queue-type", "none");

        await generateQueue(container);
        await closeQueue();

        strictEqual(container.has("events-queue"), false);

    });

    it("should fail when Kafka is enabled without brokers", async () => {

        const container = await _container(join(root, "missing"));

        container.get("conf").set("events.queue-type", "kafka");

        await rejects(() => {
            return generateQueue(container);
        }, /Kafka brokers are missing/);
        strictEqual(container.has("events-queue"), false);

        container.get("conf").set("events.kafka.brokers", " , ");

        await rejects(() => {
            return generateQueue(container);
        }, /Kafka brokers are empty/);
        strictEqual(container.has("events-queue"), false);

    });

    it("should connect, store, and disconnect a stubbed producer", async () => {

        const container = await _container(join(root, "on"));

        container.get("conf").set("events.queue-type", "kafka");
        container.get("conf").set("events.kafka.brokers", " kafka:9092, other:9092 ");
        container.get("conf").set("events.kafka.client-id", "mia-test");
        container.get("conf").set("events.kafka.tls", true);
        container.set("plugins-manager", {
            "socketMiddleware": () => {
                return undefined;
            }
        });

        await _stubKafka(async (calls) => {

            await generateQueue(container);

            strictEqual(calls.connect, 1);
            strictEqual("function" === typeof container.get("events-queue").connect, true);
            strictEqual(calls.config.brokers.join(","), "kafka:9092,other:9092");
            strictEqual(calls.config.clientId, "mia-test");
            strictEqual(calls.config.ssl, true);

            await closeQueue();
            strictEqual(calls.disconnect, 1);

        });

    });

});
