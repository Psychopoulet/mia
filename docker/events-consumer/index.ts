// consts

    const QUEUE_TYPE: string = String(process.env.EVENTS_QUEUE_TYPE ?? "").trim();

// module

async function start (): Promise<void> {

    if ("kafka" === QUEUE_TYPE) {

        const startKafka = (await import("./kafka")).default;

        await startKafka();
        return;

    }

    if ("redis" === QUEUE_TYPE) {

        const startRedis = (await import("./redis")).default;

        await startRedis();
        return;

    }

    throw new Error("EVENTS_QUEUE_TYPE must be kafka or redis");

}

start().catch((err: Error): void => {
    console.error(err.message);
    process.exit(1);
});
