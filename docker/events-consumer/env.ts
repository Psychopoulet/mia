// module

export default function requiredEnv (name: string): string {

    const value: string | undefined = process.env[name];

    if (undefined === value || "" === value.trim()) {
        throw new Error(name + " is missing");
    }

    return value.trim();

}
