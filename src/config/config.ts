import path from "node:path";
import {pathToFileURL} from "node:url";
import {exists} from "../util/fs";
import {CompilerOptions} from "../options/options";
import {log, warn} from "../util/log";
import {CompileError} from "../compile/compile-error";
import {validateConfig} from "./validate";

// Looked up in this order in the working directory when --config is not given
const CONFIG_FILE_NAMES = ['sass-compiler.config.js', 'sass-compiler.config.mjs', 'sass-compiler.config.cjs'];

const DEFAULT_ENTRY: CompileEntry = {
    baseDir: '.',
    outputConfig: {
        directory: '.',
        filename: '[name].css',
    },
    // Like Sass: every file except partials (`_vars.scss`) and hidden files
    filenames: /^[^_.].*\.(scss|sass)$/
}

const DEFAULT_CONFIG: SassCompilerConfig = {
    entries: [
        DEFAULT_ENTRY
    ],
}

export type ManifestConfig = {
    path: string;
    filename?: string;
}

export interface SassCompilerConfig {
    entries: CompileEntry[];
}

export interface CompileEntry {
    baseDir: string;
    outputConfig: {
        directory: string;
        filename: string;
        manifest?: ManifestConfig;
    }
    filenames: RegExp;
    minify?: boolean;
    sourceMap?: boolean;
}

/**
 * Output options in the alternative (README) format: `output: { filename, manifest }`.
 */
export type OutputOptions = {
    filename?: string;
    manifest?: ManifestConfig;
}

/**
 * An entry as written by the user. Every field is optional and two formats are accepted:
 * - `outputConfig: { directory, filename, manifest }`
 * - `outputDir` + `output: { filename, manifest }`
 * When both are given, `outputConfig` takes precedence.
 */
export interface UserCompileEntry {
    baseDir?: string;
    outputConfig?: Partial<CompileEntry['outputConfig']>;
    outputDir?: string;
    output?: OutputOptions;
    filenames?: RegExp;
    minify?: boolean;
    sourceMap?: boolean;
}

/**
 * The configuration as written by the user. A top-level `output` applies to every entry
 * that does not define its own.
 */
export interface UserSassCompilerConfig {
    entries?: UserCompileEntry[];
    output?: OutputOptions;
}

/**
 * Normalize a user entry, in any of the accepted formats, into a complete CompileEntry.
 * @param entry The entry as written by the user
 * @param globalOutput The top-level `output` options, if any
 */
export const normalizeEntry = (entry: UserCompileEntry, globalOutput?: OutputOptions): CompileEntry => {
    const baseDir = entry.baseDir || DEFAULT_ENTRY.baseDir;

    const normalized: CompileEntry = {
        baseDir,
        outputConfig: {
            directory: entry.outputConfig?.directory ?? entry.outputDir ?? baseDir,
            // An empty template is no template: use the default one
            filename: (entry.outputConfig?.filename ?? entry.output?.filename ?? globalOutput?.filename)
                || DEFAULT_ENTRY.outputConfig.filename,
        },
        filenames: entry.filenames ?? DEFAULT_ENTRY.filenames,
    };

    const manifest = entry.outputConfig?.manifest ?? entry.output?.manifest ?? globalOutput?.manifest;
    if (manifest) {
        normalized.outputConfig.manifest = manifest;
    }
    if (entry.minify !== undefined) {
        normalized.minify = entry.minify;
    }
    if (entry.sourceMap !== undefined) {
        normalized.sourceMap = entry.sourceMap;
    }

    return normalized;
}

/**
 * Normalize a user configuration, in any of the accepted formats, into a complete SassCompilerConfig.
 * A configuration without entries compiles the current directory, like having no configuration file.
 * An unknown key or a boolean of another type is reported as a warning.
 * @param userConfig The configuration as written by the user
 * @throws CompileError if a value has the wrong type or a required one is missing
 */
export const normalizeConfig = (userConfig: UserSassCompilerConfig): SassCompilerConfig => {
    const {errors, warnings} = validateConfig(userConfig);
    if (errors.length > 0) {
        throw new CompileError(`Invalid configuration:\n${errors.map(error => `  - ${error}`).join('\n')}`);
    }
    warnings.forEach(warn);

    if (!userConfig.entries || userConfig.entries.length === 0) {
        return DEFAULT_CONFIG;
    }

    return {
        entries: userConfig.entries.map(entry => normalizeEntry(entry, userConfig.output)),
    };
}

/**
 * Get the configuration out of a loaded module: `export default` in ES modules, `module.exports` in CommonJS (which
 * `import()` exposes as the default export) or, without a default export, the named exports
 * (`export const entries = ...`).
 * @param module The module namespace returned by `import()`
 */
const resolveExport = (module: Record<string, unknown>): UserSassCompilerConfig => {
    // The namespace of a CommonJS module also has the names Node detects in it, and `module.exports` in recent
    // versions: take the default export, so that they are not reported as unknown keys
    let config: unknown = 'default' in module ? module.default : module;
    // A CommonJS file compiled from an ES module (`exports.default = ...`) nests the configuration once more
    while (config !== null && typeof config === 'object' && !('entries' in config) && 'default' in config) {
        config = config.default;
    }
    return config as UserSassCompilerConfig;
};

/**
 * Find the configuration file: the one given in the options, relative to the working directory, or the first default
 * one that exists.
 * @returns The absolute path, or null if no default file exists
 */
const findConfigFile = async (options: CompilerOptions): Promise<string | null> => {
    if (options.config) {
        // Relative paths are relative to the working directory; absolute paths are kept as they are
        const configPath = path.resolve(process.cwd(), options.config);
        if (!await exists(configPath)) {
            return Promise.reject(new CompileError(`Configuration file not found: ${options.config}`));
        }
        return configPath;
    }

    for (const fileName of CONFIG_FILE_NAMES) {
        const configPath = path.resolve(process.cwd(), fileName);
        if (await exists(configPath)) {
            return configPath;
        }
    }
    return null;
};

export const loader = async (options: CompilerOptions): Promise<SassCompilerConfig> => {
    const configPath = await findConfigFile(options);

    if (configPath === null) {
        log(`Configuration file not found, using default configuration`);
        return DEFAULT_CONFIG;
    }

    log(`Using configuration file: ${configPath}`);

    // A native import() loads both ES modules and CommonJS. It takes a URL, so that absolute Windows paths work.
    const userConfig = resolveExport(await import(pathToFileURL(configPath).href));

    log(`Configuration file found, using user configuration: ${JSON.stringify(userConfig)}`);

    const config = normalizeConfig(userConfig);

    log(`Configuration file loaded: ${JSON.stringify(config)}`);

    return config;
}
