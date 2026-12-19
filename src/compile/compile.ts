import {CompilerOptions} from "../options/options";
import {CompileEntry, SassCompilerConfig} from "../config/config";
import {EntryCompiler} from "./entry-compiler";
import {Manifest} from "../config/manifest";
import path from "node:path";

export class Compiler {
    /* STATIC */
    public static build(options?: CompilerOptions): Compiler {
        return new Compiler(options);
    }

    /* INSTANCE */
    private readonly entryCompilers: EntryCompiler[] = [];
    private readonly manifests: Map<string, Manifest> = new Map();
    private constructor(private readonly options?: CompilerOptions) {
    }

    /**
     * Get the manifest for an entry, sharing a single instance between entries that write to the same file.
     * @param entry The entry
     * @private
     */
    private getManifest(entry: CompileEntry): Manifest | undefined {
        const manifestConfig = entry.outputConfig?.manifest;
        if (!manifestConfig) {
            return undefined;
        }
        const key = path.resolve(manifestConfig.path, manifestConfig.filename ?? 'manifest.json');
        let manifest = this.manifests.get(key);
        if (!manifest) {
            manifest = Manifest.build(manifestConfig);
            this.manifests.set(key, manifest);
        }
        return manifest;
    }

    /**
     * Process a single entry from the configuration file.
     * @param entry The entry to process
     * @private
     */
    private async processEntry(entry: CompileEntry): Promise<void> {
        const entryCompiler = EntryCompiler.build(entry, {
            options: this.options,
            manifest: this.getManifest(entry),
        });
        this.entryCompilers.push(entryCompiler);
        await entryCompiler.compile();
    }

    /**
     * Compile the Sass files in the configuration.
     * @param config The configuration to use
     */
    public async compile(config: SassCompilerConfig): Promise<void> {
        await Promise.all(config.entries.map(async entry => await this.processEntry(entry).catch(async (err) => {
            console.error(`Error processing entry:`, err);
        })));
    }

    /**
     * Stop the compiler.
     */
    public async stop(): Promise<void> {
        await Promise.all(this.entryCompilers.map(entryCompiler => entryCompiler.stop()));
    }
}