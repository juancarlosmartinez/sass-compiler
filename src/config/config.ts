import path from "node:path";
import {exists} from "../util/fs";
import {CompilerOptions} from "../options/options";
import {log} from "../util/log";
import {CompileError} from "../compile/compile-error";

const CONFIG_FILE_NAME = 'sass-compiler.config.js';

const DEFAULT_ENTRY: CompileEntry = {
    baseDir: '.',
    outputConfig: {
        directory: '.',
        filename: '[name].css',
    },
    filenames: /^[a-zA-Z].+\.(scss|sass)$/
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
            filename: entry.outputConfig?.filename ?? entry.output?.filename ?? globalOutput?.filename ?? DEFAULT_ENTRY.outputConfig.filename,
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
 * @param userConfig The configuration as written by the user
 */
export const normalizeConfig = (userConfig: UserSassCompilerConfig): SassCompilerConfig => {
    if (!userConfig.entries || userConfig.entries.length === 0) {
        return DEFAULT_CONFIG;
    }

    return {
        entries: userConfig.entries.map(entry => normalizeEntry(entry, userConfig.output)),
    };
}

export const loader = async (options: CompilerOptions): Promise<SassCompilerConfig> => {
    log(`Loading configuration file: ${options.config || CONFIG_FILE_NAME}`);

    // Relative paths are relative to the working directory; absolute paths are kept as they are
    const configPath = path.resolve(process.cwd(), options.config || CONFIG_FILE_NAME);

    if (options.config && !await exists(configPath)) {
        return Promise.reject(new CompileError(`Configuration file not found: ${options.config}`));
    }

    log(`Using configuration file: ${configPath}`);

    let config: SassCompilerConfig;

    if (!await exists(configPath)) {
        config = DEFAULT_CONFIG;
        log(`Configuration file not found, using default configuration`);
    } else {
        const userConfig: UserSassCompilerConfig = await import(configPath);

        log(`Configuration file found, using user configuration: ${JSON.stringify(userConfig)}`);

        config = normalizeConfig(userConfig);

        log(`Configuration file loaded: ${JSON.stringify(config)}`);
    }

    return config;
}