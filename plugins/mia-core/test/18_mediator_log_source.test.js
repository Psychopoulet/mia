// deps

    // natives
    const { join } = require("node:path");
    const { mkdtemp, readFile } = require("node:fs/promises");
    const { tmpdir } = require("node:os");
    const { deepStrictEqual, rejects, strictEqual } = require("node:assert");

    // externals
    const { NotFoundError } = require("node-pluginsmanager-plugin");

    // locals
    const {
        installStubs,
        resetStubs,
        restoreStubs,
        stubs,
        createContainer
    } = require("./helpers/mediatorHarness");
    const { authHeaders } = require("./helpers/authStoreHarness");

    installStubs();

    const Mediator = require("../lib/src/Mediator.ts").default;

// consts

    const DESCRIPTOR_FILE = join(__dirname, "..", "lib", "data", "Descriptor.json");
    const FROM = "2024-03-01T00:00:00.000Z";
    const TO = "2024-03-02T00:00:00.000Z";
    const LEVELS = [
        "critical",
        "error",
        "warning",
        "success",
        "info",
        "debug"
    ];

    function _row (message) {

        return {
            "id": 1,
            "level": "info",
            "message": message,
            "timestamp": new Date("2024-03-01T10:00:00.000Z"),
            "meta": null
        };

    }

    function _applyLogs (container, options) {

        if (options && Object.hasOwn(options, "db-logs-type")) {

            if (null === options["db-logs-type"]) {
                container.delete("db-logs-type");
            }
            else {
                container.set("db-logs-type", options["db-logs-type"]);
            }

        }

        if (options?.redisLogs) {
            container.set("redis-logs", options.redisLogs);
        }

    }

    async function _mediator (options) {

        resetStubs();

        stubs.tokenGetUserByToken = () => {
            return Promise.resolve({
                "name": "admin",
                "isAdmin": true,
                "token": "tok-admin"
            });
        };

        const mediator = new Mediator({
            "descriptor": options.descriptor,
            "externalResourcesDirectory": options.resourcesDir
        });
        const container = createContainer();

        _applyLogs(container, options);
        await mediator._initWorkSpace(container);

        return mediator;

    }

    function _redisReader (rows, calls) {

        return {
            "countInRange": () => {
                calls.push("count");
                return Promise.resolve(rows.length);
            },
            "findInRange": () => {
                calls.push("find");
                return Promise.resolve(rows);
            },
            "destroyInRange": () => {
                calls.push("destroy");
                return Promise.resolve(rows.length);
            },
            "getLogsLimits": () => {
                calls.push("limits");
                return Promise.resolve({
                    "oldest": new Date(FROM),
                    "newest": new Date(TO)
                });
            }
        };

    }

// tests

describe("mediator log source", () => {

    let descriptor = null;
    let resourcesDir = "";

    beforeAll(async () => {

        descriptor = JSON.parse(await readFile(DESCRIPTOR_FILE, "utf-8"));
        resourcesDir = await mkdtemp(join(tmpdir(), "mia-core-log-source-"));

    });

    afterAll(() => {
        restoreStubs();
    });

    it("should read SQL even when Redis is mounted", async () => {

        const calls = [];
        const mediator = await _mediator({
            "descriptor": descriptor,
            "resourcesDir": resourcesDir,
            "db-logs-type": "sql",
            "redisLogs": {
                "reader": _redisReader([ _row("from redis") ], calls)
            }
        });

        stubs.logCountInRange = () => {
            return Promise.resolve(1);
        };
        stubs.logFindInRange = () => {
            return Promise.resolve([ _row("from sql") ]);
        };

        const content = await mediator.getLogs({
            "query": {
                "from": FROM,
                "to": TO
            }
        });

        strictEqual(content, "2024-03-01T10:00:00.000Z [INFO] from sql");
        deepStrictEqual(calls, []);

        await mediator._releaseWorkSpace();

    });

    it("should read Redis when SQL is off", async () => {

        const calls = [];
        const mediator = await _mediator({
            "descriptor": descriptor,
            "resourcesDir": resourcesDir,
            "db-logs-type": "redis",
            "redisLogs": {
                "reader": _redisReader([ _row("from redis") ], calls)
            }
        });

        const content = await mediator.getLogs({
            "query": {
                "from": FROM,
                "to": TO
            }
        });

        strictEqual(content, "2024-03-01T10:00:00.000Z [INFO] from redis");
        deepStrictEqual(calls, [ "count", "find" ]);

        await mediator._releaseWorkSpace();

    });

    it("should reject NotFoundError when neither store is active", async () => {

        const mediator = await _mediator({
            "descriptor": descriptor,
            "resourcesDir": resourcesDir,
            "db-logs-type": null
        });
        const query = {
            "from": FROM,
            "to": TO
        };

        await rejects(() => {
            return mediator.getLogs({
                "query": query
            });
        }, NotFoundError);

        await rejects(() => {
            return mediator.deleteLogs({
                ...authHeaders("tok-admin"),
                "query": query
            });
        }, NotFoundError);

        await rejects(() => {
            return mediator.getLogsLimits();
        }, NotFoundError);

        deepStrictEqual(await mediator.getLogsLevels(), LEVELS);

        await mediator._releaseWorkSpace();

    });

});
