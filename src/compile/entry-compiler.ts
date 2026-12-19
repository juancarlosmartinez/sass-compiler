import crypto from "node:crypto";
import path from "node:path";
import {fileURLToPath} from "node:url";
import {mkdir, readdir, rm, unlink} from "node:fs/promises";

import {FSWatcher, watch} from "chokidar";
import sass from "sass";

import {log} from "../util/log";
import {exists, isDir, writeFile} from "../util/fs";
import {CompileEntry} from "../config/config";
import {CompilerOptions} from "../options/options";
import {Manifest} from "../config/manifest";
import {ChangeQueue} from "./event/change-queue";
import {ChangeEvent} from "./event/change-event";
import {CompileError} from "./compile-error";

const SASS_EXTENSIONS = ['.scss', '.sass'];
const NAME_PLACEHOLDER = '[name]';
const HASH_PLACEHOLDER = '[hash]';
const HASH_LENGTH = 8;
const SOURCE_MAP_EXTENSION = '.map';

/**
 * A source map is named after its CSS file plus `.map`: get the name of that CSS file.
 */
const stripSourceMapExtension = (file: string): string =>
    file.endsWith(SOURCE_MAP_EXTENSION) ? file.slice(0, -SOURCE_MAP_EXTENSION.length) : file;

/**
 * The manifest key of a source file: its path without extension, relative to the working directory. Built from the
 * directory and the name, so that an extension in a directory name (`themes.scss/main.scss`) is kept.
 * @param dir The directory of the source file
 * @param baseName The name of the source file without its extension
 */
const manifestKey = (dir: string, baseName: string): string => path.relative(process.cwd(), path.join(dir, baseName));

type BuildOptions = {
    options?: CompilerOptions;
    manifest?: Manifest;
}

export class EntryCompiler {
    /* STATIC */
    public static build(entry: CompileEntry, buildOptions?: BuildOptions): EntryCompiler {
        const {options, manifest} = buildOptions || {};
        return new EntryCompiler(entry, options, manifest);
    }

    /* INSTANCE */
    private readonly baseDir: string;
    private readonly outputDir: string;
    private readonly filename: string;
    private readonly filenames: RegExp;
    private readonly outputFileNamePattern: RegExp | null;
    private readonly minify: boolean;
    private readonly sourceMap: boolean;
    private readonly manifest?: Manifest;
    private readonly changeQueue?: ChangeQueue;
    private _watcher: FSWatcher | null = null;
    private constructor(
        entry: CompileEntry,
        private readonly options?: CompilerOptions,
        manifest?: Manifest,
    ) {
        this.baseDir = entry.baseDir;
        this.outputDir = entry.outputConfig.directory;
        this.filename = entry.outputConfig.filename;
        this.filenames = entry.filenames;
        this.outputFileNamePattern = this.buildOutputFileNamePattern();

        if (manifest) {
            this.manifest = manifest;
        } else if (entry.outputConfig?.manifest) {
            this.manifest = Manifest.build(entry.outputConfig.manifest);
            log(`Building manifest for entry at ${this.baseDir}`);
        }

        if (entry.minify !== undefined) {
            this.minify = entry.minify;
        } else {
            this.minify = !options?.watch;
        }

        // Opt-in: source maps expose the paths of the sources, so they are not generated unless asked for
        this.sourceMap = entry.sourceMap ?? false;

        if (this.options?.watch) {
            this.changeQueue = new ChangeQueue();
        }
    }

    private matchFile(file: string): boolean {
        return this.filenames.test(file);
    }

    /**
     * Whether a change to this file must trigger a recompilation in watch mode: the compiled files themselves and
     * any other Sass file, such as partials (`_variables.scss`), that the compiled files may import.
     * Plain `.css` files are not watched, because the output directory may be the base directory.
     * @param file The file name
     * @private
     */
    private isWatchedFile(file: string): boolean {
        return this.matchFile(file) || SASS_EXTENSIONS.includes(path.extname(file).toLowerCase());
    }

    public async compile(): Promise<void> {
        const baseDir = path.join(process.cwd(), this.baseDir);
        const outputDir = path.join(process.cwd(), this.outputDir);

        if (!await exists(baseDir) || !await isDir(baseDir)) {
            return Promise.reject(new CompileError(`Base directory not found: ${baseDir}`));
        }
        if (!await exists(outputDir)) {
            let tries = 0;
            let created: boolean = false;
            let mkDirError: Error | null = null;
            while (!created && tries < 3) {
                await mkdir(outputDir, {
                    recursive: true
                }).then(() => {
                    created = true;
                }).catch(e => {
                    mkDirError = e;
                    tries++;
                    return false;
                });
            }

            if (!created) {
                return Promise.reject(new CompileError(`Error creating directory ${outputDir}: ${mkDirError}`));
            }

            log(`Created directory ${outputDir}`);
        }

        // Start watching before the initial compilation: a change made while it runs queues a new one instead of
        // being lost
        if (this.options?.watch) {
            await this.startWatcher(baseDir, outputDir);
        }

        // Initial processor
        const failed = await this.processDirs(baseDir, outputDir).catch(err => {
            console.error(err);
            return Promise.reject(new Error(`Error processing directory ${this.baseDir}`));
        });

        // The manifest is rebuilt on every run: save it even if nothing was compiled, so that it does not keep entries
        // whose files have just been removed
        await this.manifest?.save();

        // In watch mode the errors have been reported and the watcher keeps running, waiting for a fix
        if (failed > 0 && !this.options?.watch) {
            return Promise.reject(new CompileError(`${failed} file(s) failed to compile in ${this.baseDir}`));
        }
    }

    /**
     * Start the watcher and wait until it has scanned the base directory, so that every change made after this
     * resolves is seen.
     * @param baseDir The absolute path of the base directory
     * @param outputDir The absolute path of the output directory
     */
    private async startWatcher(baseDir: string, outputDir: string): Promise<void> {
        log(`Watching directory ${baseDir}...`);

        this._watcher = watch(baseDir, {
            ignored: (file, _stats) => !!_stats && _stats.isFile() && !this.isWatchedFile(path.basename(file)),
            // The initial compilation already processes the existing files
            ignoreInitial: true,
            persistent: true,
            interval: 100,
            depth: 10,
        });

        const recompile = async (): Promise<void> => {
            try {
                // Compilation errors have already been reported by processFile
                await this.processDir(baseDir, outputDir);
            } catch (err) {
                console.error(err);
                return Promise.reject(new Error(`Error processing directory ${this.baseDir}`));
            }
        };

        this._watcher.on('all', async (event, watchPath) => {
            log(`File ${watchPath} has been ${event}`);
            switch (event) {
                case 'add':
                case 'change':
                    this.changeQueue?.push(new ChangeEvent(event, recompile));
                    break;
                case 'unlink':
                    if (!this.matchFile(path.basename(watchPath))) {
                        // A partial has no output of its own: recompile so the files that import it are updated
                        // (or report that they no longer compile).
                        this.changeQueue?.push(new ChangeEvent('change', recompile));
                        break;
                    }
                    this.changeQueue?.push(new ChangeEvent('unlink', async () => {
                        try {
                            return await this.doUnlink(watchPath, baseDir, outputDir);
                        } catch (err) {
                            console.error(err);
                            return Promise.reject(new Error(`Error processing unlink for file ${watchPath}`));
                        }
                    }));
                    break;
                case 'unlinkDir':
                    this.changeQueue?.push(new ChangeEvent('unlinkDir', async () => {
                        try {
                            return await this.doUnlinkDir(watchPath, baseDir, outputDir);
                        } catch (err) {
                            console.error(err);
                            return Promise.reject(new Error(`Error processing unlinkDir for directory ${watchPath}`));
                        }
                    }));
                    break;
            }
        });

        const watcher = this._watcher;
        await new Promise<void>(resolve => watcher.once('ready', () => resolve()));
    }

    /**
     * Stop the watcher.
     */
    public async stop(): Promise<void> {
        if (this._watcher) {
            await this._watcher.close();
            this._watcher = null;
        }
        // The queue starts with the compiler, so stop it even if the watcher was never created. Wait for the change
        // being processed, so that nothing is written after this resolves.
        await this.changeQueue?.stop();
    }

    /**
     * Unlink a file.
     * @param watchPath The path of the file to unlink
     * @param baseDir The base directory
     * @param outputDir The output directory
     * @private
     */
    private async doUnlink(watchPath: string, baseDir: string, outputDir: string): Promise<void> {
        const relativeFilePath = path.relative(baseDir, watchPath);

        log(`File ${relativeFilePath} has been removed`);

        const ext = path.extname(relativeFilePath);
        const filename = path.basename(relativeFilePath, ext);

        // The compiled file lives in the output subdirectory that mirrors the source file's directory
        const targetDir = path.join(outputDir, path.dirname(relativeFilePath));
        if (!await exists(targetDir)) {
            return;
        }

        // Find the files that match the output filename pattern
        const outputFiles = await readdir(targetDir, {withFileTypes: true});
        let removed = false;

        for (const outputFile of outputFiles) {
            if (!outputFile.isFile()) {
                continue;
            }

            if (this.getBaseName(outputFile.name) === filename) {
                const outputPath = path.join(targetDir, outputFile.name);
                log(`Deleting file ${outputPath}`);
                await unlink(outputPath).catch(err => {
                    console.error(`Error deleting file ${outputPath}: ${err}`);
                });
                removed = true;
            }
        }

        if (removed && this.manifest) {
            const key = manifestKey(path.dirname(watchPath), filename);
            this.manifest.delete(key);
            await this.manifest.save();
            log(`Removed from manifest: ${key}`);
        }
    }

    /**
     * Unlink a directory.
     * @param watchPath The path of the directory to unlink
     * @param baseDir The base directory
     * @param outputDir The output directory
     * @private
     */
    private async doUnlinkDir(watchPath: string, baseDir: string, outputDir: string): Promise<void> {
        const relativePath = path.relative(baseDir, watchPath);
        if (relativePath === '' || relativePath.startsWith('..') || path.isAbsolute(relativePath)) {
            // The base directory itself: its output directory may hold anything (even be the project root)
            log(`Directory ${watchPath} has been removed: its outputs are kept`);
            return;
        }

        log(`Directory ${relativePath} has been removed`);
        await this.processOutputDir(watchPath, path.join(outputDir, relativePath));
        await this.manifest?.save();
    }

    /**
     * Process directories recursively.
     * @param inputDir The input directory
     * @param outputDir The output directory
     * @private
     */
    private async processDirs(inputDir: string, outputDir: string): Promise<number> {
        const failed = await this.processDir(inputDir, outputDir);
        await this.processOutputDir(inputDir, outputDir);
        return failed;
    }

    /**
     * Process a directory and compile all files in it.
     * @param dir The directory to process
     * @param outputDir The output directory
     * @private
     */
    private async processDir(dir: string, outputDir: string): Promise<number> {
        const files = await readdir(dir);
        const failures = await Promise.all(files.map(async (file): Promise<number> => {
            const fullPath = path.join(dir, file);
            if (await isDir(fullPath)) {
                return this.processDir(fullPath, path.join(outputDir, file));
            }
            return await this.processFile(fullPath, outputDir) ? 0 : 1;
        }));
        return failures.reduce((total, failed) => total + failed, 0);
    }

    /**
     * Process the output directory and remove all CSS files that don't have a corresponding SCSS file.
     * @param inputDir The input directory
     * @param outputDir The output directory
     * @private
     */
    private async processOutputDir(inputDir: string, outputDir: string): Promise<void> {
        log(`Processing output directory ${outputDir}`);
        if (await exists(outputDir)) {
            const files = await readdir(outputDir);
            await Promise.all(files.map(async (file) => {
                const fullPath = path.join(outputDir, file);
                if (await isDir(fullPath)) {
                    await this.processOutputDir(path.join(inputDir, file), fullPath);
                } else {
                    const extension = this.filename ? path.extname(this.filename) : '.css';

                    // Source maps are cleaned up like the CSS files they belong to
                    if (stripSourceMapExtension(file).endsWith(extension)) {
                        const generatedBaseName = this.getBaseName(file);
                        if (generatedBaseName === null) {
                            // Not generated from the filename template: leave it alone
                            return;
                        }

                        // A removed input directory has no sources left: its outputs are removed one by one, so
                        // that the files the compiler did not generate are kept
                        const inputFiles = await readdir(inputDir).catch(() => [] as string[]);
                        const exists = inputFiles.find(inputFile => {
                            const ext = path.extname(inputFile);
                            return generatedBaseName == path.basename(inputFile, ext) && this.matchFile(inputFile);
                        });

                        if (!exists) {
                            await unlink(fullPath).catch(err => {
                                console.error(`Error deleting file ${fullPath}: ${err}`);
                            });

                            if (this.manifest) {
                                // Same key as processFile: the source path without extension, not the output path.
                                // The manifest is saved once the whole output directory has been processed.
                                const key = manifestKey(inputDir, generatedBaseName);
                                this.manifest.delete(key);
                                log(`Removed from manifest: ${key}`);
                            }
                        }

                        // Check if the current directory is empty and delete it if it is.
                        const outputFiles = await readdir(outputDir);
                        if (outputFiles.length === 0) {
                            await rm(outputDir, {
                                force: true,
                                recursive: true
                            }).catch(err => {
                                console.error(`Error deleting directory ${outputDir}: ${err}`);
                            });
                        }
                    }
                }
            }));

            // A removed input directory whose output directory only had subdirectories
            if (!await exists(inputDir) && await exists(outputDir) && (await readdir(outputDir)).length === 0) {
                await rm(outputDir, {force: true, recursive: true}).catch(err => {
                    console.error(`Error deleting directory ${outputDir}: ${err}`);
                });
            }
        } else {
            log(`Output directory ${outputDir} not found`);
        }
    }

    /**
     * Process a file and compile it to CSS.
     * @param file The file path to process
     * @param outputDir The output directory
     * @private
     */
    private async processFile(file: string, outputDir: string): Promise<boolean> {
        if (this.matchFile(path.basename(file))) {
            try {
                const result = sass.compile(file, {
                    style: this.minify ? 'compressed' : 'expanded',
                    sourceMap: this.sourceMap,
                });
                log(`Compiled successfully: ${file}`);
                // The hash is computed before adding the sourceMappingURL comment, which contains the file name
                const outFilename = this.buildOutputFileName(file, result.css);
                const outFile = path.join(outputDir, outFilename);
                const mapFile = `${outFile}${SOURCE_MAP_EXTENSION}`;

                if (result.sourceMap) {
                    // Sass neither writes the map nor adds the comment that links it, and its sources are absolute
                    // file: URLs, so make them relative to the map file
                    const map = {
                        ...result.sourceMap,
                        file: outFilename,
                        sources: result.sourceMap.sources.map(source => this.toMapSource(source, path.dirname(mapFile))),
                    };
                    await writeFile(outFile, `${result.css}\n/*# sourceMappingURL=${encodeURI(path.basename(mapFile))} */\n`);
                    await writeFile(mapFile, JSON.stringify(map));
                } else {
                    await writeFile(outFile, result.css);
                    // Remove the map left by a previous build with source maps enabled
                    await rm(mapFile, {force: true});
                }

                await this.removeStaleOutputs(file, outputDir, outFilename);

                if (this.manifest) {
                    const key = manifestKey(path.dirname(file), path.basename(file, path.extname(file)));
                    const value = path.relative(process.cwd(), outFile);
                    this.manifest.add(key, value);
                    await this.manifest.save();
                }
                log(`Output written to: ${outFile}`);
            } catch (e) {
                // Sass error messages already include the location and a snippet of the source
                console.error(`Error compiling ${path.relative(process.cwd(), file)}:\n${e instanceof Error ? e.message : e}`);
                return false;
            }
        }
        return true;
    }

    /**
     * Remove the outputs of a source file other than the one just written: with `[hash]` in the template, every change
     * produces a new file name and the previous file (and its source map) would be left behind.
     * They are removed after writing the new file, so there is always a compiled file in place.
     * @param file The source file path
     * @param outputDir The output directory
     * @param outFilename The output file name just written
     * @private
     */
    private async removeStaleOutputs(file: string, outputDir: string, outFilename: string): Promise<void> {
        // Without [hash] the output name never changes, so there is nothing to remove
        if (!this.filename?.includes(HASH_PLACEHOLDER)) {
            return;
        }

        const name = path.basename(file, path.extname(file));
        const keep = [outFilename, `${outFilename}${SOURCE_MAP_EXTENSION}`];
        const outputFiles = await readdir(outputDir, {withFileTypes: true});

        await Promise.all(outputFiles
            .filter(outputFile => outputFile.isFile() && !keep.includes(outputFile.name) && this.getBaseName(outputFile.name) === name)
            .map(async outputFile => {
                const stalePath = path.join(outputDir, outputFile.name);
                log(`Deleting previous output ${stalePath}`);
                await rm(stalePath, {force: true});
            }));
    }

    /**
     * Convert a source of a Sass source map (an absolute file: URL) into a path relative to the map file.
     * @param source The source URL
     * @param mapDir The directory of the map file
     * @private
     */
    private toMapSource(source: string, mapDir: string): string {
        if (!source.startsWith('file:')) {
            return source;
        }
        return path.relative(mapDir, fileURLToPath(source)).split(path.sep).join('/');
    }

    /**
     * Build the output file name from the `filename` template, replacing every `[name]` and `[hash]`.
     * @param file The source file path
     * @param content The compiled CSS, used for `[hash]`
     * @private
     */
    private buildOutputFileName(file: string, content: string): string {
        const name = path.basename(file, path.extname(file));

        if (!this.filename) {
            return `${name}.css`;
        }

        let outputFilename = this.filename;
        if (outputFilename.includes(HASH_PLACEHOLDER)) {
            const hash = crypto.createHash('md5').update(content).digest('hex').substring(0, HASH_LENGTH);
            outputFilename = outputFilename.split(HASH_PLACEHOLDER).join(hash);
        }

        return outputFilename.split(NAME_PLACEHOLDER).join(name);
    }

    /**
     * Build a regex that matches the file names generated from the `filename` template, capturing `[name]`.
     * It is the inverse of buildOutputFileName.
     * @private
     */
    private buildOutputFileNamePattern(): RegExp | null {
        if (!this.filename || !this.filename.includes(NAME_PLACEHOLDER)) {
            return null;
        }

        let nameSeen = false;
        const source = this.filename
            .split(/(\[name]|\[hash])/)
            .map(part => {
                switch (part) {
                    case NAME_PLACEHOLDER:
                        if (nameSeen) {
                            return '\\k<name>';
                        }
                        nameSeen = true;
                        return '(?<name>.+)';
                    case HASH_PLACEHOLDER:
                        return `[0-9a-f]{${HASH_LENGTH}}`;
                    default:
                        return part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
                }
            })
            .join('');

        return new RegExp(`^${source}$`);
    }

    /**
     * Get the source file name (without extension) that an output file was generated from.
     * @param file The output file name: a CSS file or its source map
     * @returns The source name, or null if the file does not match the `filename` template
     * @private
     */
    private getBaseName(file: string): string | null {
        const cssFile = stripSourceMapExtension(file);

        if (!this.filename) {
            return path.basename(cssFile, path.extname(cssFile));
        }

        return this.outputFileNamePattern?.exec(cssFile)?.groups?.name ?? null;
    }
}