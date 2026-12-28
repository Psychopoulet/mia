// deps

    // externals
    import { Kafka } from "kafkajs";

// types & interfaces

    // externals
    import type { EachMessagePayload } from "kafkajs";

// consts

    const BROKERS: string[] = String(process.env.KAFKA_BROKERS ?? "kafka:9092")
        .split(",")
        .map((broker: string): string => {
            return broker.trim();
        })
        .filter((broker: string): boolean => {
            return "" !== broker;
        });
    const TOPIC: string = "message";
    const GROUP_ID: string = "mia-kafka-client";
    const CLIENT_ID: string = "mia-kafka-client";

    const WS_PORT: number = 8001;
    const WS_TOPIC: string = "events";

// module

async function start (): Promise<void> {

    const server = Bun.serve({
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

    const consumer = new Kafka({
        "brokers": BROKERS,
        "clientId": CLIENT_ID,
        "ssl": true
    }).consumer({
        "groupId": GROUP_ID
    });

    await consumer.connect();
    await consumer.subscribe({
        "topic": TOPIC,
        "fromBeginning": true
    });

    await consumer.run({
        "eachMessage": async (payload: EachMessagePayload): Promise<void> => {

            if (null === payload.message.value) {
                return;
            }

            const text: string = payload.message.value.toString();

            console.log(text);
            server.publish(WS_TOPIC, text);

        }
    });

}

start().catch((err: Error): void => {
    console.error(err.message);
});
