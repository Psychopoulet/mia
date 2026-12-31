// consts

    const WS_PORT: number = 8001;
    const WS_TOPIC: string = "events";

// module

export default function serve (): Bun.Server<undefined> {

    return Bun.serve({
        "hostname": "0.0.0.0",
        "port": WS_PORT,
        "fetch": (req: Request, bunServer: Bun.Server<undefined>): Response | undefined => {

            if (bunServer.upgrade(req)) {
                return;
            }

            return new Response("Upgrade failed", {
                "status": 500
            });

        },
        "websocket": {
            "open": (ws: Bun.ServerWebSocket<undefined>): void => {
                ws.subscribe(WS_TOPIC);
            }
        }
    });

}

export { WS_TOPIC };
