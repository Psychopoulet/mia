// types & interfaces

    // externals
    import type ConfManager from "node-confmanager";
    import type ContainerPattern from "node-containerpattern";
    import type { KafkaConfig, Producer } from "kafkajs";

// private

    let _producer: Producer | null = null;

    function _brokers (conf: ConfManager): string[] {

        if (!conf.has("events.kafka.brokers")) {
            throw new Error("Kafka brokers are missing");
        }

        const brokers: string[] = conf.get<string>("events.kafka.brokers")
            .split(",")
            .map((broker: string): string => {
                return broker.trim();
            })
            .filter((broker: string): boolean => {
                return "" !== broker;
            });

        if (0 === brokers.length) {
            throw new Error("Kafka brokers are empty");
        }

        return brokers;

    }

    function _config (conf: ConfManager): KafkaConfig {

        const config: KafkaConfig = {
            "brokers": _brokers(conf)
        };

        if (conf.has("events.kafka.client-id")) {
            config.clientId = conf.get<string>("events.kafka.client-id");
        }

        if (conf.has("events.kafka.tls")) {
            config.ssl = conf.get<boolean>("events.kafka.tls");
        }

        return config;

    }

// module

export default async function generateQueue (container: ContainerPattern): Promise<void> {

    const conf: ConfManager = container.get<ConfManager>("conf");

    if (!conf.has("events.kafka.enable") || !conf.get<boolean>("events.kafka.enable")) {
        return Promise.resolve();
    }

    if (conf.has("events.websocket.enable") && conf.get<boolean>("events.websocket.enable")) {
        throw new Error("Kafka and WebSocket events cannot both be enabled");
    }

    const { Kafka } = (await import("kafkajs")).default;
    const producer: Producer = new Kafka(_config(conf)).producer();

    await producer.connect();

    _producer = producer;
    container.set("kafka-producer", producer);

    return Promise.resolve();

}

export function closeQueue (): Promise<void> {

    if (null === _producer) {
        return Promise.resolve();
    }

    const producer: Producer = _producer;

    _producer = null;

    return producer.disconnect();

}
