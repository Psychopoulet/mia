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

// module

async function start (): Promise<void> {

    const consumer = new Kafka({
        "brokers": BROKERS,
        "clientId": CLIENT_ID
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

            console.log(payload.message.value.toString());

        }
    });

}

start().catch((err: Error): void => {
    console.error(err.message);
});
