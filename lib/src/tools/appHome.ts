/*
    eslint-disable n/no-process-env
*/

// deps

    // natives
    import { homedir } from "node:os";

// module

// Bun on Linux and macOS keeps the HOME value from process start inside os.homedir().
// Node re-reads USERPROFILE and HOME on every call. Follow those, then homedir().
export default function appHome (): string {

    const profile: string | undefined = process.env.USERPROFILE;
    const home: string | undefined = process.env.HOME;
    const fromEnv: string | undefined = "string" === typeof profile && 0 < profile.trim().length
        ? profile
        : home;

    if ("string" === typeof fromEnv && 0 < fromEnv.trim().length) {
        return fromEnv;
    }

    return homedir();

}
