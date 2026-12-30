// types & interfaces

    // externals
    import type ConfManager from "node-confmanager";
    import type ContainerPattern from "node-containerpattern";
    import type Pluginsmanager from "node-pluginsmanager";
    import type { Producer } from "kafkajs";
    import type { WebSocketServer } from "ws";
    import type { RedisClientType } from "redis";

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

        const generateKafkaQueue = (await import("../connectors/queue/kafka")).default;

        return generateKafkaQueue(container).then(() => {

            container.get<Pluginsmanager>("plugins-manager").socketMiddleware(container.get<Producer>("events-queue"));

        });

    }
    else if ("redis" === _queueType) {

        const generateRedisQueue = (await import("../connectors/queue/redis")).default;

        return generateRedisQueue(container).then(() => {

            container.get<Pluginsmanager>("plugins-manager").socketMiddleware(container.get<RedisClientType>("events-queue"));

        });

    }
    else if ("websocket" === _queueType) {

        const generateWebsocketQueue = (await import("../connectors/queue/websocket")).default;

        return generateWebsocketQueue(container).then(() => {

            container.get<Pluginsmanager>("plugins-manager").socketMiddleware(container.get<WebSocketServer>("events-queue"));

        });

    }

    return Promise.resolve();

}

export async function closeQueue (): Promise<void> {

    if ("kafka" === _queueType) {

        const closeKafkaQueue = (await import("../connectors/queue/kafka")).closeQueue;

        return closeKafkaQueue();

    }
    else if ("redis" === _queueType) {

        const closeRedisQueue = (await import("../connectors/queue/redis")).closeQueue;

        return closeRedisQueue();

    }
    else if ("websocket" === _queueType) {

        const closeWebsocketQueue = (await import("../connectors/queue/websocket")).closeQueue;

        return closeWebsocketQueue();

    }

    return Promise.resolve();

}
