import fs from "node:fs";
import path from "node:path";
import {parseArgs} from "node:util";

const PACKAGE_NAME = 'node-sass-compiler';
const UNKNOWN_VERSION = 'unknown';

/**
 * Get the version of this package from its own package.json, looking up from this file's directory
 * (`src/options`, `dist/options` or a bundle). The working directory is not used: it belongs to the user's project.
 * @param startDir The directory to start looking from
 * @returns The version, or 'unknown' if the package.json is not found
 */
export const readOwnVersion = (startDir: string = __dirname): string => {
    let dir = startDir;
    for (;;) {
        const file = path.join(dir, 'package.json');
        if (fs.existsSync(file)) {
            try {
                const packageJSON = JSON.parse(fs.readFileSync(file, 'utf-8'));
                if (packageJSON.name === PACKAGE_NAME && typeof packageJSON.version === 'string') {
                    return packageJSON.version;
                }
            } catch {
                // Not a valid package.json: keep looking
            }
        }

        const parent = path.dirname(dir);
        if (parent === dir) {
            return UNKNOWN_VERSION;
        }
        dir = parent;
    }
}

export const HELP = `Usage: sass-compiler [options]

Options:
  --config <path>  Path to the configuration file (default: sass-compiler.config.js)
  --watch          Watch for file changes and recompile
  --verbose        Show more information
  -v, --version    Show the version number
  -h, --help       Show this help`;

/**
 * The command line arguments are not valid. Its message says what is wrong.
 */
export class UsageError extends Error {
    public constructor(message: string) {
        super(message);
        this.name = 'UsageError';
    }
}

export interface CompilerOptions {
    config?: string;
    watch?: boolean;
    verbose?: boolean;
}

interface CommandLineOptions extends CompilerOptions {
    help?: boolean;
    version?: boolean;
}

export class Options implements CompilerOptions {
    /* STATIC */
    /**
     * Parse the command line arguments.
     * @param args The arguments, without the node executable and the script
     * @throws UsageError If an option is unknown, a value is missing or there are positional arguments
     */
    public static build(args: string[] = process.argv.slice(2)): Options {
        try {
            const {values} = parseArgs({
                args,
                options: {
                    config: {type: 'string'},
                    watch: {type: 'boolean'},
                    verbose: {type: 'boolean'},
                    help: {type: 'boolean', short: 'h'},
                    version: {type: 'boolean', short: 'v'},
                },
                // Fail on typos instead of ignoring them
                strict: true,
                allowPositionals: false,
                // --no-watch, --no-verbose
                allowNegative: true,
            });

            return new Options(values);
        } catch (err) {
            // parseArgs explains what is wrong (unknown option, missing value...)
            const message = err instanceof Error ? err.message : String(err);
            throw new UsageError(`${message}\nRun 'sass-compiler --help' to see the available options.`);
        }
    }

    /* INSTANCE */
    private constructor(private readonly _data: CommandLineOptions = {}) {
    }

    public get config(): string|undefined {
        return this._data.config;
    }

    public get watch(): boolean {
        return this._data.watch ?? false;
    }

    public get verbose(): boolean {
        return this._data.verbose ?? false;
    }

    public get help(): boolean {
        return this._data.help ?? false;
    }

    public get version(): boolean {
        return this._data.version ?? false;
    }
}
