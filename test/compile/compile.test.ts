import {Compiler} from "../../src/compile/compile";
import {exists} from "../../src/util/fs";
import {unlink, rm, writeFile, mkdir, readFile, readdir} from "node:fs/promises";
import {Log} from "../../src/util/log";
import {CompileError} from "../../src/compile/compile-error";

const scssContent = `
    body {
      .my-class {
        color: #000000;
      }
    }
`;

const scssContentChanged = `
    body {
      .my-class {
        color: #ffffff;
      }
    }
`;

describe('Compiler', () => {

    beforeEach(async () => {
        Log.init({
            verbose: true
        });
        await mkdir('test/compile/scss', {
            recursive: true
        });
        await writeFile('test/compile/scss/test.scss', scssContent);
    });

    it('should build a new instance of Compiler', async () => {
        const compiler = Compiler.build();

        await compiler.compile({
            entries: [{
                baseDir: 'test/compile/scss',
                outputConfig: {
                    directory: 'test/compile/css/v1',
                    filename: '[name].css'
                },
                filenames: /\.scss$/
            }]
        });

        expect(compiler).toBeInstanceOf(Compiler);

        expect(await exists('test/compile/css/v1')).toBe(true);
        expect(await exists('test/compile/css/v1/test.css')).toBe(true);

        await unlink('test/compile/scss/test.scss');

        expect(await exists('test/compile/scss//test.scss')).toBe(false);
        expect(await exists('test/compile/css/v1/test.css')).toBe(true);

        await compiler.compile({
            entries: [{
                baseDir: 'test/compile/scss',
                outputConfig: {
                    directory: 'test/compile/css/v1',
                    filename: '[name].css'
                },
                filenames: /\.scss$/
            }]
        });

        expect(await exists('test/compile/css/v1/test.css')).toBe(false);

        await compiler.stop();
    });

    it('should build a new instance of Compiler with watch option', async () => {
        const compiler = Compiler.build({
            watch: true
        });

        expect(compiler).toBeInstanceOf(Compiler);

        await compiler.compile({
            entries: [{
                baseDir: 'test/compile/scss',
                outputConfig: {
                    directory: 'test/compile/css/v1',
                    filename: '[name].css'
                },
                filenames: /\.scss$/
            }]
        });

        expect(await exists('test/compile/css/v1')).toBe(true);
        expect(await exists('test/compile/css/v1/test.css')).toBe(true);

        await unlink('test/compile/scss/test.scss');

        expect(await exists('test/compile/scss/test.scss')).toBe(false);
        expect(await exists('test/compile/css/v1/test.css')).toBe(true);

        await compiler.stop();
    });

    it('should change css on change scss file', async () => {
        const compiler = Compiler.build({
            watch: true
        });

        expect(compiler).toBeInstanceOf(Compiler);

        await compiler.compile({
            entries: [{
                baseDir: 'test/compile/scss',
                outputConfig: {
                    directory: 'test/compile/css/v1',
                    filename: '[name].css'
                },
                filenames: /\.scss$/
            }]
        });

        expect(await exists('test/compile/css/v1')).toBe(true);
        expect(await exists('test/compile/css/v1/test.css')).toBe(true);

        await writeFile('test/compile/scss/test.scss', scssContentChanged);

        expect(await exists('test/compile/scss/test.scss')).toBe(true);
        expect(await exists('test/compile/css/v1/test.css')).toBe(true);

        await compiler.stop();
    });

    it('should change css on change scss file minified', async () => {
        const compiler = Compiler.build({
            watch: true
        });

        expect(compiler).toBeInstanceOf(Compiler);

        await compiler.compile({
            entries: [{
                baseDir: 'test/compile/scss',
                outputConfig: {
                    directory: 'test/compile/css/v1',
                    filename: '[name].css'
                },
                filenames: /\.scss$/,
                minify: true,
                sourceMap: false
            }]
        });

        expect(await exists('test/compile/css/v1')).toBe(true);
        expect(await exists('test/compile/css/v1/test.css')).toBe(true);

        await writeFile('test/compile/scss/test.scss', scssContentChanged);

        expect(await exists('test/compile/scss/test.scss')).toBe(true);
        expect(await exists('test/compile/css/v1/test.css')).toBe(true);

        await compiler.stop();
    });

    it('should delete css on delete scss file', async () => {
        const compiler = Compiler.build({
            watch: true
        });

        expect(compiler).toBeInstanceOf(Compiler);

        await compiler.compile({
            entries: [{
                baseDir: 'test/compile/scss',
                outputConfig: {
                    directory: 'test/compile/css/v1',
                    filename: '[name].css'
                },
                filenames: /\.scss$/
            }]
        });

        expect(await exists('test/compile/css/v1')).toBe(true);
        expect(await exists('test/compile/css/v1/test.css')).toBe(true);

        await rm('test/compile/scss/test.scss', {
            force: true,
            recursive: true
        });

        expect(await exists('test/compile/scss/test.scss')).toBe(false);
        await new Promise(resolve => setTimeout(resolve, 1000));
        expect(await exists('test/compile/css/v1/test.css')).toBe(false);

        await compiler.stop();
    });

    it('should delete css dir on delete scss dir', async () => {
        const compiler = Compiler.build({
            watch: true
        });

        await mkdir('test/compile/scss/src', {
            recursive: true
        });

        expect(compiler).toBeInstanceOf(Compiler);

        await compiler.compile({
            entries: [{
                baseDir: 'test/compile/scss',
                outputConfig: {
                    directory: 'test/compile/css/v1',
                    filename: '[name].css'
                },
                filenames: /\.scss$/
            }]
        });

        await writeFile('test/compile/scss/src/test.scss', scssContentChanged);

        await new Promise(resolve => setTimeout(resolve, 1000));

        expect(await exists('test/compile/css/v1/test.css')).toBe(true);
        expect(await exists('test/compile/css/v1/src/test.css')).toBe(true);

        await rm('test/compile/scss/src', {
            force: true,
            recursive: true
        });

        await new Promise(resolve => setTimeout(resolve, 1000));

        expect(await exists('test/compile/scss/src')).toBe(false);

        await compiler.stop();
    });

    it('should delete css dir on delete scss dir', async () => {
        await mkdir('test/compile/css/v1/src', {
            recursive: true
        });

        await Promise.all([
            writeFile('test/compile/css/v1/test.css', 'body { color: #000000; }'),
            writeFile('test/compile/css/v1/src/test.css', 'body { color: #000000; }')
        ]);

        expect(await exists('test/compile/css/v1/test.css')).toBe(true);
        expect(await exists('test/compile/css/v1/src/test.css')).toBe(true);
        expect(await exists('test/compile/scss/src/test.scss')).toBe(false);

        const compiler = Compiler.build();

        await compiler.compile({
            entries: [{
                baseDir: 'test/compile/scss',
                outputConfig: {
                    directory: 'test/compile/css/v1',
                    filename: '[name].css'
                },
                filenames: /\.scss$/
            }]
        });

        await new Promise(resolve => setTimeout(resolve, 1000));

        await compiler.stop();

        expect(await exists('test/compile/css/v1/test.css')).toBe(true);
        expect(await exists('test/compile/css/v1/src/test.css')).toBe(false);
        expect(await exists('test/compile/css/v1/src')).toBe(false);
        expect(await exists('test/compile/scss/src/test.scss')).toBe(false);
    });

    it('should recompile on partial change', async () => {
        await writeFile('test/compile/scss/_vars.scss', '$color: #000000;');
        await writeFile('test/compile/scss/main.scss', '@use "vars";\n.a { color: vars.$color; }');

        const compiler = Compiler.build({
            watch: true
        });

        await compiler.compile({
            entries: [{
                baseDir: 'test/compile/scss',
                outputConfig: {
                    directory: 'test/compile/css/v1',
                    filename: '[name].css'
                },
                filenames: /^[a-zA-Z].+\.(scss|sass)$/
            }]
        });

        try {
            expect(await readFile('test/compile/css/v1/main.css', 'utf-8')).toContain('#000000');
            expect(await exists('test/compile/css/v1/_vars.css')).toBe(false);

            // Let the watcher finish its initial scan before changing the partial
            await new Promise(resolve => setTimeout(resolve, 1000));
            await writeFile('test/compile/scss/_vars.scss', '$color: #ffffff;');
            await new Promise(resolve => setTimeout(resolve, 1000));

            expect(await readFile('test/compile/css/v1/main.css', 'utf-8')).toContain('#ffffff');
            expect(await exists('test/compile/css/v1/_vars.css')).toBe(false);
        } finally {
            // Stop the watcher even if an assertion fails, so Jest can exit
            await compiler.stop();
        }
    });

    it('should delete only the nested css on delete nested scss file', async () => {
        await mkdir('test/compile/scss/sub', {
            recursive: true
        });
        await writeFile('test/compile/scss/sub/test.scss', scssContent);

        const compiler = Compiler.build({
            watch: true
        });

        await compiler.compile({
            entries: [{
                baseDir: 'test/compile/scss',
                outputConfig: {
                    directory: 'test/compile/css/v1',
                    filename: '[name].css'
                },
                filenames: /\.scss$/
            }]
        });

        try {
            expect(await exists('test/compile/css/v1/test.css')).toBe(true);
            expect(await exists('test/compile/css/v1/sub/test.css')).toBe(true);

            // Let the watcher finish its initial scan before deleting the file
            await new Promise(resolve => setTimeout(resolve, 1000));
            await unlink('test/compile/scss/sub/test.scss');
            await new Promise(resolve => setTimeout(resolve, 1000));

            expect(await exists('test/compile/css/v1/sub/test.css')).toBe(false);
            // The file with the same name in the root must not be touched
            expect(await exists('test/compile/css/v1/test.css')).toBe(true);
        } finally {
            // Stop the watcher even if an assertion fails, so Jest can exit
            await compiler.stop();
        }
    });

    describe('errors', () => {
        const entry = (baseDir: string, directory: string) => ({
            baseDir,
            outputConfig: {
                directory,
                filename: '[name].css'
            },
            filenames: /\.scss$/
        });

        it('should reject when a file fails to compile, after compiling the rest', async () => {
            await writeFile('test/compile/scss/broken.scss', 'body { color: red');

            const promise = Compiler.build().compile({
                entries: [entry('test/compile/scss', 'test/compile/css/v1')]
            });

            await expect(promise).rejects.toBeInstanceOf(CompileError);
            await expect(promise).rejects.toThrow('1 file(s) failed to compile in test/compile/scss');
            expect(await exists('test/compile/css/v1/test.css')).toBe(true);
            expect(await exists('test/compile/css/v1/broken.css')).toBe(false);
        });

        it('should reject when the base directory does not exist', async () => {
            const promise = Compiler.build().compile({
                entries: [entry('test/compile/does-not-exist', 'test/compile/css/v1')]
            });

            await expect(promise).rejects.toBeInstanceOf(CompileError);
            await expect(promise).rejects.toThrow(/^Base directory not found: .*test\/compile\/does-not-exist$/);
        });

        it('should reject when the base directory is a file', async () => {
            const promise = Compiler.build().compile({
                entries: [entry('test/compile/scss/test.scss', 'test/compile/css/v1')]
            });

            await expect(promise).rejects.toThrow(/^Base directory not found: /);
        });

        it('should compile the other entries when one fails and report it', async () => {
            const promise = Compiler.build().compile({
                entries: [
                    entry('test/compile/does-not-exist', 'test/compile/css/v1'),
                    entry('test/compile/scss', 'test/compile/css/v2'),
                ]
            });

            await expect(promise).rejects.toThrow(/^Base directory not found: /);
            expect(await exists('test/compile/css/v2/test.css')).toBe(true);
        });

        it('should keep watching when a file fails to compile in watch mode', async () => {
            await writeFile('test/compile/scss/broken.scss', 'body { color: red');

            const compiler = Compiler.build({
                watch: true
            });

            try {
                await expect(compiler.compile({
                    entries: [entry('test/compile/scss', 'test/compile/css/v1')]
                })).resolves.toBeUndefined();

                // Let the watcher finish its initial scan before fixing the file
                await new Promise(resolve => setTimeout(resolve, 1000));
                await writeFile('test/compile/scss/broken.scss', 'body { color: red; }');
                await new Promise(resolve => setTimeout(resolve, 1000));

                expect(await exists('test/compile/css/v1/broken.css')).toBe(true);
            } finally {
                // Stop the watcher even if an assertion fails, so Jest can exit
                await compiler.stop();
            }
        });
    });

    describe('source maps', () => {
        const entry = (sourceMap: boolean | undefined, filename = '[name].css') => ({
            baseDir: 'test/compile/scss',
            outputConfig: {
                directory: 'test/compile/css/v1',
                filename
            },
            filenames: /\.scss$/,
            ...(sourceMap === undefined ? {} : {sourceMap}),
        });

        it.each([false, true])('should not write a source map by default (watch: %s)', async (watch) => {
            const compiler = Compiler.build({watch});

            await compiler.compile({entries: [entry(undefined)]});
            await compiler.stop();

            expect(await exists('test/compile/css/v1/test.css')).toBe(true);
            expect(await exists('test/compile/css/v1/test.css.map')).toBe(false);
            expect(await readFile('test/compile/css/v1/test.css', 'utf-8')).not.toContain('sourceMappingURL');
        });

        it('should write the source map and link it from the css', async () => {
            await Compiler.build().compile({entries: [entry(true)]});

            const css = await readFile('test/compile/css/v1/test.css', 'utf-8');
            expect(css).toMatch(/\/\*# sourceMappingURL=test\.css\.map \*\/\n$/);

            const map = JSON.parse(await readFile('test/compile/css/v1/test.css.map', 'utf-8'));
            expect(map.version).toBe(3);
            expect(map.file).toBe('test.css');
            expect(map.sources).toEqual(['../../scss/test.scss']);
            expect(map.mappings).not.toBe('');
        });

        it('should name the source map after a hashed css file', async () => {
            await Compiler.build().compile({entries: [entry(true, '[name].[hash].css')]});

            // Same hash as without source maps: the comment is not part of it
            expect(await exists('test/compile/css/v1/test.704c8bb7.css')).toBe(true);
            expect(await exists('test/compile/css/v1/test.704c8bb7.css.map')).toBe(true);
            expect(await readFile('test/compile/css/v1/test.704c8bb7.css', 'utf-8'))
                .toContain('/*# sourceMappingURL=test.704c8bb7.css.map */');
        });

        it('should not write a source map when disabled, and remove an old one', async () => {
            await Compiler.build().compile({entries: [entry(true)]});
            expect(await exists('test/compile/css/v1/test.css.map')).toBe(true);

            await Compiler.build().compile({entries: [entry(false)]});
            expect(await exists('test/compile/css/v1/test.css.map')).toBe(false);
            expect(await readFile('test/compile/css/v1/test.css', 'utf-8')).not.toContain('sourceMappingURL');
        });

        it('should remove the source map with its css when the source is deleted', async () => {
            await Compiler.build().compile({entries: [entry(true)]});
            expect(await exists('test/compile/css/v1/test.css.map')).toBe(true);

            await unlink('test/compile/scss/test.scss');
            await Compiler.build().compile({entries: [entry(true)]});

            expect(await exists('test/compile/css/v1/test.css')).toBe(false);
            expect(await exists('test/compile/css/v1/test.css.map')).toBe(false);
        });

        it('should remove the source map with its css when the source is deleted in watch mode', async () => {
            const compiler = Compiler.build({
                watch: true
            });

            await compiler.compile({entries: [entry(true)]});

            try {
                expect(await exists('test/compile/css/v1/test.css.map')).toBe(true);

                // Let the watcher finish its initial scan before deleting the file
                await new Promise(resolve => setTimeout(resolve, 1000));
                await unlink('test/compile/scss/test.scss');
                await new Promise(resolve => setTimeout(resolve, 1000));

                expect(await exists('test/compile/css/v1/test.css')).toBe(false);
                expect(await exists('test/compile/css/v1/test.css.map')).toBe(false);
            } finally {
                // Stop the watcher even if an assertion fails, so Jest can exit
                await compiler.stop();
            }
        });
    });

    describe('hashed output filenames', () => {
        const entry = {
            baseDir: 'test/compile/scss',
            outputConfig: {
                directory: 'test/compile/css/v1',
                filename: '[name].[hash].css'
            },
            filenames: /\.scss$/,
            sourceMap: true,
        };
        const outputs = async () => (await readdir('test/compile/css/v1')).sort();

        it('should remove the previous output of a file when its content changes', async () => {
            // A different source whose name starts like the other one: its output must be kept
            await writeFile('test/compile/scss/test.theme.scss', scssContent);

            await Compiler.build().compile({entries: [entry]});
            const first = await outputs();
            expect(first).toHaveLength(4);

            await writeFile('test/compile/scss/test.scss', scssContentChanged);
            await Compiler.build().compile({entries: [entry]});
            const second = await outputs();

            // test.<new hash>.css and its map replace the previous ones; test.theme.* is untouched
            expect(second).toHaveLength(4);
            expect(second.filter(file => file.startsWith('test.theme.'))).toEqual(first.filter(file => file.startsWith('test.theme.')));
            expect(second.filter(file => !file.startsWith('test.theme.'))).not.toEqual(first.filter(file => !file.startsWith('test.theme.')));
            expect(second.filter(file => /^test\.[0-9a-f]{8}\.css(\.map)?$/.test(file))).toHaveLength(2);
        });

        it('should remove the previous output of a file when its content changes in watch mode', async () => {
            const compiler = Compiler.build({
                watch: true
            });

            await compiler.compile({entries: [entry]});

            try {
                const first = await outputs();
                expect(first).toHaveLength(2);

                // Let the watcher finish its initial scan before changing the file
                await new Promise(resolve => setTimeout(resolve, 1000));
                await writeFile('test/compile/scss/test.scss', scssContentChanged);
                await new Promise(resolve => setTimeout(resolve, 1000));

                const second = await outputs();
                expect(second).toHaveLength(2);
                expect(second).not.toEqual(first);
            } finally {
                // Stop the watcher even if an assertion fails, so Jest can exit
                await compiler.stop();
            }
        });
    });

    it('should keep css files generated with a prefixed output filename', async () => {
        const entries = [{
            baseDir: 'test/compile/scss',
            outputConfig: {
                directory: 'test/compile/css/v1',
                filename: 'app-[name].css'
            },
            filenames: /\.scss$/
        }];

        await Compiler.build().compile({entries});
        expect(await exists('test/compile/css/v1/app-test.css')).toBe(true);

        // A second run cleans the output directory: the generated file must survive it
        await Compiler.build().compile({entries});
        expect(await exists('test/compile/css/v1/app-test.css')).toBe(true);

        // Once the source is deleted, the next run removes it
        await unlink('test/compile/scss/test.scss');
        await Compiler.build().compile({entries});
        expect(await exists('test/compile/css/v1/app-test.css')).toBe(false);
    });

    it('should generate css files with custom output filename', async () => {
        const compiler = Compiler.build();

        await compiler.compile({
            entries: [{
                baseDir: 'test/compile/scss',
                outputConfig: {
                    directory: 'test/compile/css/v1',
                    filename: '[name].[hash].css'
                },
                filenames: /\.scss$/
            }],
        });

        expect(await exists('test/compile/css/v1')).toBe(true);
        expect(await exists('test/compile/css/v1/test.704c8bb7.css')).toBe(true);

    });

    afterEach(async () => {
        await Promise.all([
            rm('test/compile/scss', {
                recursive: true,
                force: true
            }),
            rm('test/compile/css', {
                recursive: true,
                force: true
            })
        ]);
    });
});