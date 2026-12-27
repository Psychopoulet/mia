/* eslint-disable n/no-process-exit */
// - n/no-process-exit is disabled because we need to exit the process manually

// deps

    // natives
    import { join } from "node:path";

    // externals
    import ContainerPattern from "node-containerpattern";

    // locals
    import registerAppData from "./tools/init/registerAppData";
    import ensureAppDirectories from "./tools/init/ensureAppDirectories";
    import generateConf from "./tools/init/generateConf";
    import generateDatabase from "./tools/init/generateDatabase";
    import generateLogger, { closeLogs } from "./tools/init/generateLogger";
    import generateQueue, { closeQueue } from "./tools/init/generateQueue";
    import generatePlugins, { initPlugins } from "./tools/init/generatePlugins";
    import generateServer, { listenServer } from "./tools/init/generateServer";
    import generateSystray from "./tools/init/generateSystray";

// types & interfaces

    // externals
    import type Pluginsmanager from "node-pluginsmanager";
    import type ConfManager from "node-confmanager";
    import type { Sequelize } from "sequelize";

    // locals
    import type { iLogger } from "./tools/init/generateLogger";

// consts

    const container: ContainerPattern = new ContainerPattern();

// module

export default function startApplication (): Promise<void> {

    return Promise.resolve().then((): void => {

        container
            .set("log", {
                "debug": console.debug,
                "info": console.info,
                "success": console.log,
                "warning": console.warn,
                "error": console.error
            })
            .document("log", "App logger");

    // register app data

    }).then((): Promise<void> => {

        return registerAppData(container);

    // ensure app directories

    }).then((): Promise<void> => {

        return ensureAppDirectories(container);

    // generate and load conf

    }).then((): Promise<void> => {

        return generateConf(container);

    // generate database

    }).then((): Promise<void> => {

        return generateDatabase(container);

    // generate advanced logger

    }).then((): Promise<void> => {

        return generateLogger(container);

    // log basic data

    }).then((): void => {

        const log: iLogger = container.get<iLogger>("log");

        log.success(container.get<string>("app.name") + " (v" + container.get<string>("app.version") + ")");
        log.debug("env file : " + join(container.get<string>("data-directory"), ".env"));
        log.debug("logs directory : " + container.get<string>("logs-directory"));

        const conf: ConfManager = container.get<ConfManager>("conf");

        if (conf.has("database-uri") && "" !== conf.get<string>("database-uri").trim()) {
            log.debug("database uri : " + conf.get<string>("database-uri"));
        }
        else {
            log.debug("database file : " + container.get<string>("database-file"));
        }

        log.debug("events queue type : " + conf.get<string>("events.queue-type"));

    // load plugins

    }).then((): Promise<void> => {

        return generatePlugins(container);

    // create server

    }).then((): Promise<void> => {

        return generateServer(container);

    // create event queue

    }).then((): Promise<void> => {

        return generateQueue(container);

    // init plugins

    }).then((): Promise<void> => {

        return initPlugins(container);

    // listen

    }).then((): Promise<void> => {

        return listenServer(container);

    // tray, after the server is listening
    }).then((): Promise<void> => {

        function _handleKill (): void {

            const pluginsManager: Pluginsmanager = container.get<Pluginsmanager>("plugins-manager");

            pluginsManager.releaseAll().then((): Promise<void> => {

                return pluginsManager.destroyAll();

            }).then((): Promise<void> => {

                if (container.has("database")) {
                    return container.get<Sequelize>("database").close();
                }

                return Promise.resolve();

            }).then((): Promise<void> => {

                return closeQueue();

            }).then((): Promise<void> => {

                return closeLogs();

            }).then((): void => {

                process.exit(0);

            }).catch((err: Error): void => {

                console.error("");
                console.error("Impossible to properly end the application");
                console.error(err);
                console.error("");

                process.exitCode = 1;
                process.exit(1);

            });

        }

        process
            .on("SIGTERM", _handleKill)
            .on("SIGINT", _handleKill);

        return generateSystray(container, _handleKill);

    // fail to run
    }).catch((err: Error): void => {

        if (container.has("log")) {

            container.get<iLogger>("log").error("Global script failed");
            container.get<iLogger>("log").error(err.message);
            container.get<iLogger>("log").debug(err.stack as string);

        }
        else {

            console.error("Global script failed");
            console.error(err);

        }

        process.exitCode = 1;
        process.exit(1);

    });

}

// loaded by a test : export only. started as the program : boot.
if (require.main === module) {

    startApplication().catch((): void => {

        // startup and shutdown failures already exit from inside startApplication

    });

}
