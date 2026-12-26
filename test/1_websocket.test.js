// deps

    // natives
    const { createServer } = require("node:http");
    const { strictEqual } = require("node:assert");

    // externals
    const ContainerPattern = require("node-containerpattern");
    const { WebSocket } = require("ws");

    // locals
    const generateQueue = require("../lib/src/connectors/queue/websocket.ts").default;
    const { closeQueue } = require("../lib/src/connectors/queue/websocket.ts");

// private

    function _logger () {

        function noop () {
            // ignore log output
        }

        return {
            "critical": noop,
            "debug": noop,
            "error": noop,
            "info": noop,
            "success": noop,
            "warning": noop
        };

    }

    function _listen (server) {

        return new Promise((resolve) => {
            server.listen(0, "127.0.0.1", resolve);
        });

    }

    function _close (server) {

        return new Promise((resolve) => {
            server.close(resolve);
        });

    }

// tests

describe("websocket events", () => {

    it("should leave the websocket server closed when it was never started", async () => {

        await closeQueue();

    });

    it("should close connected clients and stop the websocket server", async () => {

        const server = createServer();
        const container = new ContainerPattern();

        await _listen(server);

        container.set("log", _logger());
        container.set("web-server", server);

        await generateQueue(container);

        const address = server.address();
        const socket = new WebSocket("ws://127.0.0.1:" + String(address.port));

        await new Promise((resolve, reject) => {

            socket.once("open", resolve);
            socket.once("error", reject);

        });

        const closed = new Promise((resolve) => {
            socket.once("close", resolve);
        });

        await closeQueue();
        await closed;

        strictEqual(container.get("events-queue").clients.size, 0);

        await closeQueue();
        await _close(server);

    });

});
