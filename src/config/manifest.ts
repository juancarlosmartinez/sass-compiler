import {ManifestConfig} from "./config";
import fs from "node:fs/promises";
import path from "node:path";

export class Manifest {
    /* STATIC */
    public static build(config: ManifestConfig): Manifest {
        return new Manifest(config.path, config.filename);
    }

    /* INSTANCE */
    private readonly path: string;
    private readonly mapping: Record<string, string>;
    /** The last save requested; never rejects, since write() reports its own errors */
    private lastSave: Promise<void> = Promise.resolve();
    /** A save that has been requested but has not started writing yet */
    private queuedSave: Promise<void> | null = null;
    private constructor(private readonly _basedir: string, private readonly _name: string = 'manifest.json') {
        this.path = path.join(this._basedir, this._name);
        this.mapping = {};
    }

    /**
     * Add a file to the manifest.
     * @param original The original file path
     * @param compiled The compiled file path
     */
    public add(original: string, compiled: string): void {
        this.mapping[original] = compiled;
    }

    /**
     * Get the compiled file path for the original file.
     * @param original The original file path
     * @returns The compiled file path or undefined if not found
     */
    public get(original: string): string | undefined {
        return this.mapping[original];
    }

    /**
     * Delete item from the manifest.
     */
    public delete(original: string): void {
        delete this.mapping[original];
    }

    /**
     * Save the manifest to the file system.
     *
     * Saves are serialized: a save requested while another one is waiting to start joins it, since that one will
     * write the latest mapping anyway. Each write goes to a temporary file that is then renamed over the manifest, so
     * it is never seen half-written, and no lock file is needed (a lock left behind by a killed process used to block
     * every later save).
     */
    public save(): Promise<void> {
        if (this.queuedSave) {
            return this.queuedSave;
        }

        const save = this.lastSave.then(() => {
            // From now on, later changes need a new write
            this.queuedSave = null;
            return this.write();
        });

        this.queuedSave = save;
        this.lastSave = save;
        return save;
    }

    private async write(): Promise<void> {
        // Sort the keys to ensure consistent order
        const sortedMapping: Record<string, string> = {};
        for (const key of Object.keys(this.mapping).sort()) {
            sortedMapping[key] = this.mapping[key];
        }

        const tmpFile = `${this.path}.${process.pid}.tmp`;
        try {
            await fs.mkdir(path.dirname(this.path), {recursive: true});
            await fs.writeFile(tmpFile, JSON.stringify(sortedMapping, null, 2));
            await fs.rename(tmpFile, this.path);
        } catch (error: unknown) {
            await fs.rm(tmpFile, {force: true}).catch(() => {});
            console.error(`Error saving manifest to ${this.path}:`, error);
        }
    }
}