// deps

    // externals
    import { RedisClient } from "bun";

// types & interfaces

    interface iBulkResponse {
        "errors": boolean;
        "items": Array<Record<string, { "error"?: unknown }>>;
    }


// consts

    const TIME_KEY: string = "logs:time";
    const ROW_PREFIX: string = "logs:row:";
    const PERIOD: number = 10000;
    const OVERLAP: number = 60000;
    const INDEX: string = "mia-logs";

    const REDIS_URL: string = String(process.env.REDIS_URL); // rediss://utilisateur:motdepasse@hôte:port/db
    const ELASTICSEARCH_URL: string = String(process.env.ELASTICSEARCH_URL);

    const redis: RedisClient = new RedisClient(REDIS_URL);

// private

    // attributes

        let _since: number = 0;

    // methods

        function _id (member: string): string {

            return String(Number(member));

        }

        function _bulkBody (members: string[], rows: Array<string | null>): string {

            return rows.reduce((body: string, row: string | null, i: number): string => {

                if (null === row) {
                    return body;
                }

                return body + JSON.stringify({
                    "index": {
                        "_index": INDEX,
                        "_id": _id(members[i])
                    }
                }) + "\n" + row + "\n";

            }, "");

        }

        async function _index (members: string[]): Promise<void> {

            const rows: Array<string | null> = await redis.mget(...members.map((member: string): string => {
                return ROW_PREFIX + _id(member);
            }));

            const response: Response = await fetch(ELASTICSEARCH_URL + "/_bulk", {
                "method": "POST",
                "headers": {
                    "Content-Type": "application/x-ndjson"
                },
                "body": _bulkBody(members, rows)
            });

            if (!response.ok) {
                throw new Error("Elasticsearch bulk failed with HTTP " + String(response.status));
            }

            const result: iBulkResponse = await response.json() as iBulkResponse;

            if (result.errors) {

                console.error("Some log rows were rejected", JSON.stringify(result.items.find((item: Record<string, { "error"?: unknown }>): boolean => {
                    return undefined !== Object.values(item)[0].error;
                })));

            }

        }

        async function _poll (): Promise<void> {

            const until: number = Date.now();
            const members: string[] = await redis.zrangebyscore(TIME_KEY, _since, until);

            if (0 < members.length) {
                await _index(members);
            }

            _since = until - OVERLAP;

        }

        function _loop (): void {

            _poll().catch((err: Error): void => {
                console.error(err.message);
            }).finally((): void => {
                setTimeout(_loop, PERIOD);
            });

        }

// module

_loop();
