import {CompilerOptions} from "../options/options";

let instance: Log|null = null;

export class Log {
    /* STATIC */
    public static init(options: CompilerOptions): Log {
        return instance = new Log(options);
    }

    /* INSTANCE */
    private constructor(public readonly options: CompilerOptions) {
    }

    public log(message: string): void {
        if (this.options.verbose) {
            console.log(message);
        }
    }
}


/**
 * Log a message in verbose mode. Without Log.init, as when the library is used directly, nothing is logged.
 */
export const log = (message: string): void => {
    instance?.log(message);
}