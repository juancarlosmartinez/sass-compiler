import {Compiler} from "./compile/compile";
import {normalizeConfig, UserSassCompilerConfig} from "./config/config";
import {Log} from "./util/log";

export {CompileError} from "./compile/compile-error";
export type {
    UserSassCompilerConfig as SassCompilerConfig,
    UserCompileEntry as CompileEntry,
    OutputOptions,
    ManifestConfig,
} from "./config/config";

/**
 * Options for {@link compile}.
 */
export interface CompileOptions {
    /**
     * Keep watching the base directories and recompile on changes, until {@link SassCompiler.stop} is called.
     */
    watch?: boolean;
    /**
     * Log more information about the compilation process.
     */
    verbose?: boolean;
}

/**
 * A running compilation, returned by {@link compile}.
 */
export interface SassCompiler {
    /**
     * Stop watching. Only needed in watch mode.
     */
    stop(): Promise<void>;
}

/**
 * Compile the Sass files of every entry in the configuration, like the `sass-compiler` command does
 * with a `sass-compiler.config.js` file.
 * @param config The configuration, in any of the formats accepted by the configuration file
 * @param options The compile options
 * @returns A handle to stop watching, once the initial compilation has finished
 * @throws CompileError if a file fails to compile (except in watch mode) or the configuration is invalid
 */
export const compile = async (config: UserSassCompilerConfig, options: CompileOptions = {}): Promise<SassCompiler> => {
    Log.init(options);

    const compiler = Compiler.build(options);

    try {
        await compiler.compile(normalizeConfig(config));
    } catch (err) {
        // Do not leave the watchers of the entries that did start running
        await compiler.stop();
        throw err;
    }

    return {
        stop: () => compiler.stop(),
    };
}
