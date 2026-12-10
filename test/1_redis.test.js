/*
    eslint-disable n/no-process-env
*/

// deps

    // natives
    const { mkdir, mkdtemp, rm, writeFile } = require("node:fs/promises");
    const { tmpdir } = require("node:os");
    const { join } = require("node:path");
    const { rejects, strictEqual } = require("node:assert");

    // externals
    const ContainerPattern = require("node-containerpattern");

    // locals
    const generateConf = require("../lib/src/tools/init/generateConf.ts").default;
    const generateDatabase = require("../lib/src/tools/init/generateDatabase.ts").default;
    const generateLogger = require("../lib/src/tools/init/generateLogger.ts").default;
    const { closeLogs } = require("../lib/src/tools/init/generateLogger.ts");
    const startApplication = require("../lib/src/main.cts").default;
    const User = require("../lib/src/tools/models/User.ts").default;

// private

    function _container (directory) {

        const container = new ContainerPattern();

        function _ignore () {

            // keep directory setup quiet

        }

        container.set("data-directory", directory);
        container.set("database-file", join(directory, "app.db"));
        container.set("logs-directory", join(directory, "logs"));
        container.set("log", {
            "critical": _ignore,
            "debug": _ignore,
            "error": _ignore,
            "info": _ignore,
            "success": _ignore,
            "warning": _ignore
        });

        return container;

    }

    function _has (container, name) {

        return container.get("log").transports.some((item) => {
            return name === item.constructor.name;
        });

    }

    async function _open (directory, env) {

        await mkdir(directory, {
            "recursive": true
        });

        const container = _container(directory);

        if ("string" === typeof env) {

            await writeFile(join(directory, ".env"), env, "utf-8");

        }

        await generateConf(container);

        return container;

    }

    function _useHome (directory) {

        const saved = {
            "HOME": process.env.HOME,
            "USERPROFILE": process.env.USERPROFILE
        };

        process.env.HOME = directory;
        process.env.USERPROFILE = directory;

        return saved;

    }

    function _restoreHome (saved) {

        if ("undefined" === typeof saved.HOME) {
            delete process.env.HOME;
        }
        else {
            process.env.HOME = saved.HOME;
        }

        if ("undefined" === typeof saved.USERPROFILE) {
            delete process.env.USERPROFILE;
        }
        else {
            process.env.USERPROFILE = saved.USERPROFILE;
        }

    }

    async function _redisEnv (home) {

        const dataDir = join(home, "mia", "data");

        await mkdir(dataDir, {
            "recursive": true
        });
        await writeFile(join(dataDir, ".env"), [
            "port=0",
            "logs.redis.enable=true",
            "logs.redis.host=127.0.0.1",
            "logs.redis.port=1"
        ].join("\n"), "utf-8");

    }

    async function _exitCode (run) {

        const savedExit = process.exit;

        process.exit = (code) => {
            process.exitCode = code;
        };

        try {

            await run();

            return process.exitCode;

        }
        finally {

            process.exit = savedExit;
            process.exitCode = 0;

        }

    }

    async function _release () {

        if (User.sequelize) {

            await User.sequelize.close().catch(() => {
                return null;
            });

        }

    }

// tests

describe("redis log boot", () => {

    let root = "";

    beforeAll(async () => {
        root = await mkdtemp(join(tmpdir(), "mia-redis-"));
    });

    afterAll(async () => {

        await _release();
        await rm(root, {
            "force": true,
            "recursive": true
        });

    });

    it("should log to SQL and the console when debug is on", async () => {

        const container = await _open(join(root, "debug-on"));

        await generateLogger(container);
        strictEqual(_has(container, "LogsSequelizeTransport"), true);
        strictEqual(_has(container, "LogsTransportConsole"), true);
        strictEqual(_has(container, "LogsTransportFiles"), false);
        strictEqual(_has(container, "LogsTransportRedis"), false);

    });

    it("should log to SQL without the console when debug is off", async () => {

        const container = await _open(join(root, "debug-off"), "debug=false\n");

        await generateLogger(container);
        strictEqual(_has(container, "LogsSequelizeTransport"), true);
        strictEqual(_has(container, "LogsTransportConsole"), false);
        strictEqual(_has(container, "LogsTransportFiles"), false);
        strictEqual(_has(container, "LogsTransportRedis"), false);

    });

    it("should add the file transport when logs.file.enable is true", async () => {

        const container = await _open(join(root, "file"));

        container.get("conf").set("logs.file.enable", true);
        await generateLogger(container);
        strictEqual(_has(container, "LogsTransportFiles"), true);

    });

    it("should add the console when logs.console.enable is true and debug is off", async () => {

        const container = await _open(join(root, "console-on"), "debug=false\n");

        container.get("conf").set("logs.console.enable", true);
        await generateLogger(container);
        strictEqual(_has(container, "LogsTransportConsole"), true);

    });

    it("should omit the console when logs.console.enable is false and debug is on", async () => {

        const container = await _open(join(root, "console-off"));

        container.get("conf").set("logs.console.enable", false);
        await generateLogger(container);
        strictEqual(_has(container, "LogsTransportConsole"), false);

    });

    it("should omit SQL when logs.sql.enable is false", async () => {

        const container = await _open(join(root, "sql-off"));

        container.get("conf").set("logs.sql.enable", false);
        await generateLogger(container);
        strictEqual(_has(container, "LogsSequelizeTransport"), false);

    });

    it("should omit Redis when logs.redis.enable is false even with a host", async () => {

        const container = await _open(join(root, "redis-off"));

        container.get("conf").set("logs.redis.enable", false);
        container.get("conf").set("logs.redis.host", "127.0.0.1");
        await generateLogger(container);
        strictEqual(_has(container, "LogsTransportRedis"), false);

    });

    it("should add Redis without removing SQL when a host is set", async () => {

        const container = await _open(join(root, "redis-on"));

        container.get("conf").set("logs.redis.enable", true);
        container.get("conf").set("logs.redis.host", "127.0.0.1");
        container.get("conf").set("logs.redis.port", 1);

        await rejects(() => {
            return generateLogger(container);
        });
        strictEqual(_has(container, "LogsTransportRedis"), true);
        strictEqual(_has(container, "LogsSequelizeTransport"), true);
        strictEqual(container.get("db-logs-type"), "sql");
        closeLogs(container);

    });

    it("should add Redis when logs.redis.enable is true even with an empty host", async () => {

        const container = await _open(join(root, "redis-empty"));

        container.get("conf").set("logs.redis.enable", true);
        container.get("conf").set("logs.redis.host", "");
        await generateLogger(container);
        strictEqual(_has(container, "LogsTransportRedis"), true);
        strictEqual(_has(container, "LogsSequelizeTransport"), true);

    });

    it("should store readable logs in Redis when SQL logs are off", async () => {

        const container = await _open(join(root, "redis-only"));

        container.get("conf").set("logs.sql.enable", false);
        container.get("conf").set("logs.redis.enable", true);
        container.get("conf").set("logs.redis.host", "");
        await generateLogger(container);
        strictEqual(_has(container, "LogsTransportRedis"), true);
        strictEqual(_has(container, "LogsSequelizeTransport"), false);
        strictEqual(container.get("db-logs-type"), "redis");
        await closeLogs();

    });

    it("should still create the admin user when SQL logs are off", async () => {

        const container = await _open(join(root, "admin"));

        container.get("conf").set("logs.sql.enable", false);
        await generateDatabase(container);

        const admin = await User.getByNameAndPassword("admin", "admin");

        strictEqual(admin.name, "admin");
        strictEqual(admin.isAdmin, true);
        await _release();

    });

    it("should fail the boot when Redis is enabled on 127.0.0.1 port 1", async () => {

        const home = join(root, "boot");
        const savedHome = _useHome(home);

        try {

            await _redisEnv(home);
            strictEqual(await _exitCode(startApplication), 1);

        }
        finally {

            _restoreHome(savedHome);
            await _release();

        }

    });

});
