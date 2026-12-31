// deps

    // natives
    import { join } from "node:path";

    // externals
    import Pluginsmanager from "node-pluginsmanager";

    // locals
    import installRoot from "../tools/installRoot";

// types & interfaces

    // externals
    import type ContainerPattern from "node-containerpattern";
    import type { Orchestrator, tLogType } from "node-pluginsmanager-plugin";

    // locals
    import type { iLogger } from "./generateLogger";

// module

export default function generatePlugins (container: ContainerPattern): Promise<void> {

    const logger: iLogger = container.get<iLogger>("log");

    const pluginsManager: Pluginsmanager = new Pluginsmanager({
        "directory": container.get<string>("plugins-directory"),
        "externalResourcesDirectory": container.get<string>("plugins-data-directory"),
        "logger": (type: tLogType, message: string | Error, bold?: boolean, pluginName?: string): void => {

            const msg: string = (message as Error).message ? (message as Error).message : message as string;

            switch (type) {

                case "info":
                    return logger.info(("string" === typeof pluginName ? "[" + pluginName + "] " : "") + msg);

                case "success":
                    return logger.success(("string" === typeof pluginName ? "[" + pluginName + "] " : "") + msg);

                case "warning":
                    return logger.warning(("string" === typeof pluginName ? "[" + pluginName + "] " : "") + msg);

                case "error":
                    return logger.error(("string" === typeof pluginName ? "[" + pluginName + "] " : "") + msg);

                // "data"
                // "debug"
                // "log"
                default:
                    return logger.debug(("string" === typeof pluginName ? "[" + pluginName + "] " : "") + msg);

            }

        }
    });

        container
            .set("plugins-manager", pluginsManager)
            .document("plugins-manager", "The application's plugin manager (instance of 'node-pluginsmanager' package)");

        pluginsManager.on("error", (err: Error): void => {
            logger.error(err.message);
            logger.debug(err.stack as string);
        })

        .on("loaded", (plugin: Orchestrator): void => {
            logger.debug("Plugin " + plugin.name + " (v" + plugin.version + ") loaded");
        }).on("allloaded", (): void => {
            logger.success("All plugins loaded");
        })

        .on("initialized", (plugin: Orchestrator): void => {
            logger.debug("Plugin " + plugin.name + " (v" + plugin.version + ") initialized");
        }).on("allinitialized", (): void => {
            logger.success("All plugins initialized");
        })

        .on("released", (plugin: Orchestrator): void => {
            logger.debug("Plugin " + plugin.name + " (v" + plugin.version + ") released");
        }).on("allreleased", (): void => {
            logger.warning("All plugins released");
        })

        .on("destroyed", (pluginName: string): void => {
            logger.warning("Plugin " + pluginName + " destroyed");
        }).on("alldestroyed", (): void => {
            logger.warning("All plugins destroyed");
        })

        .on("updated", (plugin: Orchestrator): void => {
            logger.success("Plugin " + plugin.name + " (v" + plugin.version + ") success");
        })

        .on("installed", (plugin: Orchestrator): void => {
            logger.success("Plugin " + plugin.name + " (v" + plugin.version + ") installed");
        }).on("uninstalled", (pluginName: string): void => {
            logger.warning("Plugin " + pluginName + " uninstalled");
        });

    return pluginsManager.setOrder([ "mia-core" ]).then((): Promise<void> => {
        return pluginsManager.addExternalPluginDirectory(join(installRoot(), "plugins", "mia-core"));
    }).then((): Promise<void> => {
        return pluginsManager.loadAll(container);
    });

}

export function initPlugins (container: ContainerPattern): Promise<void> {

    return container.get<Pluginsmanager>("plugins-manager").initAll(container);

}
