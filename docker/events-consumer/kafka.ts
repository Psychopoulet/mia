// deps

    // externals
    import { Kafka } from "kafkajs";

    // locals
    import requiredEnv from "./env";
    import serve, { WS_TOPIC } from "./serve";

// types & interfaces

    // externals
    import type { Consumer, ConsumerCrashEvent, EachMessagePayload } from "kafkajs";

// consts

    const TOPIC: string = "message";
    const GROUP_ID: string = "mia-events-consumer";
    const CLIENT_ID: string = "mia-events-consumer";

// private

    // methods

        function _brokers (): string[] {

            const brokers: string[] = requiredEnv("KAFKA_BROKERS")
                .split(",")
                .map((broker: string): string => {
                    return broker.trim();
                })
                .filter((broker: string): boolean => {
                    return "" !== broker;
                });

            if (0 === brokers.length) {
                throw new Error("KAFKA_BROKERS is empty");
            }

            return brokers;

        }

        function _tls (): boolean {

            const tls: string = requiredEnv("KAFKA_TLS");

            if ("true" !== tls && "false" !== tls) {
                throw new Error("KAFKA_TLS must be true or false");
            }

            return "true" === tls;

        }

// module

export default async function startKafka (): Promise<void> {

    const consumer: Consumer = new Kafka({
        "brokers": _brokers(),
        "clientId": CLIENT_ID,
        "ssl": _tls()
    }).consumer({
        "groupId": GROUP_ID,
        "retry": {
            "restartOnFailure": async (): Promise<boolean> => {
                return false;
            }
        }
    });

    consumer.on(consumer.events.CRASH, (event: ConsumerCrashEvent): void => {
        console.error(event.payload.error.message);
        process.exit(1);
    });

    await consumer.connect();
    await consumer.subscribe({
        "topic": TOPIC,
        "fromBeginning": true
    });

    const server: Bun.Server<undefined> = serve();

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
