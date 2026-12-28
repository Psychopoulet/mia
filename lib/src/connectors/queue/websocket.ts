// deps

    // externals
    import { WebSocketServer } from "ws";

// types & interfaces

    // natives
    import type { Server } from "node:http";

    // externals
    import type ContainerPattern from "node-containerpattern";
    import type { WebSocket } from "ws";

    // locals
    import type { iLogger } from "../../tools/init/generateLogger";

// private

    let _wss: WebSocketServer | null = null;

// module

export default async function generateQueue (container: ContainerPattern): Promise<void> {

    const server: Server = container.get<Server>("web-server");

    const wss: WebSocketServer = new WebSocketServer({
        "server": server
    });

    wss.on("error", (err: Error): void => {
        container.get<iLogger>("log").error(err.message);
    }).on("connection", (ws: WebSocket): void => {

        container.get<iLogger>("log").debug("Socket created");

        ws.on("error", (err: Error): void => {
            container.get<iLogger>("log").warning(err.message);
        });

        ws.on("close", (code: number, reason: Buffer): void => {

            if (code) {

                if (reason.length) {
                    container.get<iLogger>("log").info("Socket closed with code " + code + " (reason : " + reason.toString("utf-8") + ")");
                }
                else {
                    container.get<iLogger>("log").info("Socket closed with code " + code);
                }

            }
            else {
                container.get<iLogger>("log").debug("Socket closed");
            }

        });

    });

    _wss = wss;
    container.set("events-queue", wss);

    return Promise.resolve();

}

export function closeQueue (): Promise<void> {

    if (null === _wss) {
        return Promise.resolve();
    }

    const wss: WebSocketServer = _wss;

    _wss = null;

    return new Promise((resolve: (value: unknown) => void, reject: (reason?: unknown) => void): void => {

        wss.close((err?: Error): void => {

            if (err) {
                reject(err);
                return;
            }

            resolve(undefined);

        });

    }).then((): void => {

        wss.clients.forEach((client: WebSocket): void => {
            client.close();
        });

    });

}
