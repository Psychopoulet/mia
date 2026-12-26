// types & interfaces

    // externals
    import type ConfManager from "node-confmanager";
    import type ContainerPattern from "node-containerpattern";

// private

    let _queueType: string = "none";

// module

export default async function generateQueue (container: ContainerPattern): Promise<void> {

    const conf: ConfManager = container.get<ConfManager>("conf");

    if (!conf.has("events.queue-type")) {
        return Promise.resolve();
    }

    _queueType = conf.get<string>("events.queue-type");

    if ("kafka" === _queueType) {

        const generateKafkaQueue = (await import("../../connectors/queue/kafka")).default;

        return generateKafkaQueue(container);

    }

    return Promise.resolve();

}

export async function closeQueue (): Promise<void> {

    if ("kafka" === _queueType) {

        const closeKafkaQueue = (await import("../../connectors/queue/kafka")).closeQueue;

        return closeKafkaQueue();

    }

    return Promise.resolve();

}
