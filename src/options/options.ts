import yargs from "yargs";
import {hideBin} from "yargs/helpers";
import fs from "node:fs";
import path from "node:path";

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

export interface CompilerOptions {
    config?: string;
    watch?: boolean;
    verbose?: boolean;
}

export class Options implements CompilerOptions {
    /* STATIC */
    public static build(): CompilerOptions {
        const userInputOptions = yargs(hideBin(process.argv))
            .usage('Usage: $0 [options]')
            .help('h')
            .version(readOwnVersion())
            .alias('help', 'h')
            .alias('version', 'v')
            .options({
                'config': {
                    describe: 'Path to the configuration file',
                    type: 'string',
                },
                'watch': {
                    describe: 'Watch for file changes',
                    type: 'boolean',
                },
                'verbose': {
                    describe: 'Show more information',
                    type: 'boolean',
                }
            })
        ;

        const args = userInputOptions.parseSync();

        return new Options({
            config: args.config,
            watch: args.watch,
            verbose: args.verbose,
        });
    }

    /* INSTANCE */
    private constructor(private readonly _data: CompilerOptions = {}) {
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
}