import {afterEach, beforeEach, describe, it} from "node:test";
import assert from "node:assert/strict";
import {Compiler} from "../../src/compile/compile";
import {exists} from "../../src/util/fs";
import {unlink, rm, writeFile, mkdir, readFile, readdir} from "node:fs/promises";
import {Log} from "../../src/util/log";
import {CompileError} from "../../src/compile/compile-error";
import {EntryCompiler} from "../../src/compile/entry-compiler";
import {waitFor} from "../helpers/wait-for";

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

        assert.ok((compiler) instanceof Compiler);

        assert.equal(await exists('test/compile/css/v1'), true);
        assert.equal(await exists('test/compile/css/v1/test.css'), true);

        await unlink('test/compile/scss/test.scss');

        assert.equal(await exists('test/compile/scss//test.scss'), false);
        assert.equal(await exists('test/compile/css/v1/test.css'), true);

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

        assert.equal(await exists('test/compile/css/v1/test.css'), false);

        await compiler.stop();
    });

    it('should build a new instance of Compiler with watch option', async () => {
        const compiler = Compiler.build({
            watch: true
        });

        try {
            assert.ok(compiler instanceof Compiler);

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

            assert.equal(await exists('test/compile/css/v1'), true);
            assert.equal(await exists('test/compile/css/v1/test.css'), true);
        } finally {
            // Stop the watcher even if an assertion fails, so the test run can end
            await compiler.stop();
        }
    });

    it('should change css on change scss file', async () => {
        const compiler = Compiler.build({
            watch: true
        });

        try {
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
            assert.match(await readFile('test/compile/css/v1/test.css', 'utf-8'), /#000000/);

            await writeFile('test/compile/scss/test.scss', scssContentChanged);

            await waitFor(async () => (await readFile('test/compile/css/v1/test.css', 'utf-8')).includes('#ffffff'),
                'the css is recompiled');
        } finally {
            await compiler.stop();
        }
    });

    it('should change css on change scss file minified', async () => {
        const compiler = Compiler.build({
            watch: true
        });

        try {
            await compiler.compile({
                entries: [{
                    baseDir: 'test/compile/scss',
                    outputConfig: {
                        directory: 'test/compile/css/v1',
                        filename: '[name].css'
                    },
                    filenames: /\.scss$/,
                    minify: true
                }]
            });
            assert.equal(await readFile('test/compile/css/v1/test.css', 'utf-8'), 'body .my-class{color:#000}');

            await writeFile('test/compile/scss/test.scss', scssContentChanged);

            await waitFor(async () => await readFile('test/compile/css/v1/test.css', 'utf-8') === 'body .my-class{color:#fff}',
                'the css is recompiled minified');
        } finally {
            await compiler.stop();
        }
    });

    it('should delete css on delete scss file', async () => {
        const compiler = Compiler.build({
            watch: true
        });

        try {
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
            assert.equal(await exists('test/compile/css/v1/test.css'), true);

            // Right after compile() resolves: the watcher must already see the change
            await rm('test/compile/scss/test.scss');

            await waitFor(async () => !await exists('test/compile/css/v1/test.css'), 'the css is deleted');
        } finally {
            await compiler.stop();
        }
    });

    it('should delete css dir on delete scss dir in watch mode', async () => {
        const compiler = Compiler.build({
            watch: true
        });

        try {
            await mkdir('test/compile/scss/src', {
                recursive: true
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

            await writeFile('test/compile/scss/src/test.scss', scssContentChanged);
            await waitFor(() => exists('test/compile/css/v1/src/test.css'), 'the css of the new file is written');
            assert.equal(await exists('test/compile/css/v1/test.css'), true);

            await rm('test/compile/scss/src', {
                force: true,
                recursive: true
            });

            await waitFor(async () => !await exists('test/compile/css/v1/src'), 'the css dir is deleted');
            assert.equal(await exists('test/compile/css/v1/test.css'), true);
        } finally {
            await compiler.stop();
        }
    });

    it('should delete the css dir of a removed scss dir on compile', async () => {
        await mkdir('test/compile/css/v1/src', {
            recursive: true
        });

        await Promise.all([
            writeFile('test/compile/css/v1/test.css', 'body { color: #000000; }'),
            writeFile('test/compile/css/v1/src/test.css', 'body { color: #000000; }')
        ]);

        assert.equal(await exists('test/compile/css/v1/test.css'), true);
        assert.equal(await exists('test/compile/css/v1/src/test.css'), true);
        assert.equal(await exists('test/compile/scss/src/test.scss'), false);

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

        await compiler.stop();

        assert.equal(await exists('test/compile/css/v1/test.css'), true);
        assert.equal(await exists('test/compile/css/v1/src/test.css'), false);
        assert.equal(await exists('test/compile/css/v1/src'), false);
        assert.equal(await exists('test/compile/scss/src/test.scss'), false);
    });

    it('should recompile on partial change', async () => {
        await writeFile('test/compile/scss/_vars.scss', '$color: #000000;');
        await writeFile('test/compile/scss/main.scss', '@use "vars";\n.a { color: vars.$color; }');

        const compiler = Compiler.build({
            watch: true
        });

        try {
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

            assert.match(await readFile('test/compile/css/v1/main.css', 'utf-8'), /#000000/);
            assert.equal(await exists('test/compile/css/v1/_vars.css'), false);

            await writeFile('test/compile/scss/_vars.scss', '$color: #ffffff;');

            await waitFor(async () => (await readFile('test/compile/css/v1/main.css', 'utf-8')).includes('#ffffff'),
                'the file that uses the partial is recompiled');
            assert.equal(await exists('test/compile/css/v1/_vars.css'), false);
        } finally {
            // Stop the watcher even if an assertion fails, so the test run can end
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

        try {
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

            assert.equal(await exists('test/compile/css/v1/test.css'), true);
            assert.equal(await exists('test/compile/css/v1/sub/test.css'), true);

            await unlink('test/compile/scss/sub/test.scss');

            await waitFor(async () => !await exists('test/compile/css/v1/sub/test.css'), 'the nested css is deleted');
            // The file with the same name in the root must not be touched
            assert.equal(await exists('test/compile/css/v1/test.css'), true);
        } finally {
            // Stop the watcher even if an assertion fails, so the test run can end
            await compiler.stop();
        }
    });

    describe('removed directories in watch mode', () => {
        const entry = {
            baseDir: 'test/compile/scss',
            outputConfig: {
                directory: 'test/compile/css/v1',
                filename: '[name].css'
            },
            filenames: /\.scss$/
        };

        it('should keep the output directory when the base directory is removed', async () => {
            const compiler = Compiler.build({watch: true});

            try {
                await compiler.compile({entries: [entry]});
                // The output directory may hold anything, even be the project root
                await writeFile('test/compile/css/v1/keep.txt', 'not generated');

                await rm('test/compile/scss', {recursive: true});

                // The removed source still removes its own output
                await waitFor(async () => !await exists('test/compile/css/v1/test.css'), 'the css is deleted');
                await new Promise(resolve => setTimeout(resolve, 300));
                assert.equal(await exists('test/compile/css/v1/keep.txt'), true);
            } finally {
                await compiler.stop();
            }
        });

        it('should do nothing for a removed directory without outputs', async (t) => {
            const consoleError = t.mock.method(console, 'error', () => {});
            // Partials have no output: there is no output directory for this one
            await mkdir('test/compile/scss/parts', {recursive: true});
            await writeFile('test/compile/scss/parts/_vars.scss', '$color: #000000;');
            const compiler = Compiler.build({watch: true});

            try {
                await compiler.compile({entries: [{...entry, filenames: /^[^_].*\.scss$/}]});
                assert.equal(await exists('test/compile/css/v1/parts'), false);

                await rm('test/compile/scss/parts', {recursive: true});
                // A change made afterwards is still processed: the removal did not break the queue
                await writeFile('test/compile/scss/test.scss', scssContentChanged);

                await waitFor(async () => (await readFile('test/compile/css/v1/test.css', 'utf-8')).includes('#ffffff'),
                    'the css is recompiled');
                assert.equal(consoleError.mock.callCount(), 0);
            } finally {
                await compiler.stop();
            }
        });

        it('should remove only the generated files of a removed directory', async () => {
            await mkdir('test/compile/scss/sub/deeper', {recursive: true});
            await writeFile('test/compile/scss/sub/a.scss', scssContent);
            await writeFile('test/compile/scss/sub/deeper/b.scss', scssContent);
            const compiler = Compiler.build({watch: true});

            try {
                await compiler.compile({entries: [entry]});
                await writeFile('test/compile/css/v1/sub/notes.txt', 'not generated');

                await rm('test/compile/scss/sub', {recursive: true});

                // The changes are processed one after another: wait for the last one
                await waitFor(async () => (await readdir('test/compile/css/v1/sub')).join() === 'notes.txt',
                    'only the file that was not generated is left');
                assert.equal(await exists('test/compile/css/v1/test.css'), true);
            } finally {
                await compiler.stop();
            }
        });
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

            await assert.rejects(promise, (err: unknown) => {
                assert.ok(err instanceof CompileError);
                assert.equal(err.message, '1 file(s) failed to compile in test/compile/scss');
                return true;
            });
            assert.equal(await exists('test/compile/css/v1/test.css'), true);
            assert.equal(await exists('test/compile/css/v1/broken.css'), false);
        });

        it('should reject when the base directory does not exist', async () => {
            const promise = Compiler.build().compile({
                entries: [entry('test/compile/does-not-exist', 'test/compile/css/v1')]
            });

            await assert.rejects(promise, (err: unknown) => {
                assert.ok(err instanceof CompileError);
                assert.match(err.message, /^Base directory not found: .*test\/compile\/does-not-exist$/);
                return true;
            });
        });

        it('should reject when the base directory is a file', async () => {
            const promise = Compiler.build().compile({
                entries: [entry('test/compile/scss/test.scss', 'test/compile/css/v1')]
            });

            await assert.rejects(promise, {message: /^Base directory not found: /});
        });

        it('should compile the other entries when one fails and report it', async () => {
            const promise = Compiler.build().compile({
                entries: [
                    entry('test/compile/does-not-exist', 'test/compile/css/v1'),
                    entry('test/compile/scss', 'test/compile/css/v2'),
                ]
            });

            await assert.rejects(promise, {message: /^Base directory not found: /});
            assert.equal(await exists('test/compile/css/v2/test.css'), true);
        });

        it('should keep watching when a file fails to compile in watch mode', async () => {
            await writeFile('test/compile/scss/broken.scss', 'body { color: red');

            const compiler = Compiler.build({
                watch: true
            });

            try {
                assert.equal(await compiler.compile({
                    entries: [entry('test/compile/scss', 'test/compile/css/v1')]
                }), undefined);

                await writeFile('test/compile/scss/broken.scss', 'body { color: red; }');

                await waitFor(() => exists('test/compile/css/v1/broken.css'), 'the fixed file is compiled');
            } finally {
                // Stop the watcher even if an assertion fails, so the test run can end
                await compiler.stop();
            }
        });
    });

    it('should keep the css files that do not match the filename template', async () => {
        await mkdir('test/compile/css/v1', {recursive: true});
        await writeFile('test/compile/css/v1/vendor.css', '.vendor { color: red; }');

        await Compiler.build().compile({
            entries: [{
                baseDir: 'test/compile/scss',
                outputConfig: {
                    directory: 'test/compile/css/v1',
                    filename: '[name].[hash].css'
                },
                filenames: /\.scss$/
            }]
        });

        // vendor.css has no hash: it was not generated from a source, so it is not removed as a stale output
        assert.deepEqual((await readdir('test/compile/css/v1')).sort(), ['test.704c8bb7.css', 'vendor.css']);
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

        for (const watch of [false, true]) {
            it(`should not write a source map by default (watch: ${watch})`, async () => {
                const compiler = Compiler.build({watch});

                await compiler.compile({entries: [entry(undefined)]});
                await compiler.stop();

                assert.equal(await exists('test/compile/css/v1/test.css'), true);
                assert.equal(await exists('test/compile/css/v1/test.css.map'), false);
                assert.doesNotMatch(await readFile('test/compile/css/v1/test.css', 'utf-8'), /sourceMappingURL/);
            });
        }

        it('should keep the sources of a source map that are not files', () => {
            const entryCompiler = EntryCompiler.build(entry(true));

            assert.equal(entryCompiler['toMapSource']('data:;charset=utf-8,.a{}', '/out'), 'data:;charset=utf-8,.a{}');
            assert.equal(entryCompiler['toMapSource']('file:///src/scss/main.scss', '/out/css'), '../../src/scss/main.scss');
        });

        it('should write the source map and link it from the css', async () => {
            await Compiler.build().compile({entries: [entry(true)]});

            const css = await readFile('test/compile/css/v1/test.css', 'utf-8');
            assert.match(css, /\/\*# sourceMappingURL=test\.css\.map \*\/\n$/);

            const map = JSON.parse(await readFile('test/compile/css/v1/test.css.map', 'utf-8'));
            assert.equal(map.version, 3);
            assert.equal(map.file, 'test.css');
            assert.deepEqual(map.sources, ['../../scss/test.scss']);
            assert.notEqual(map.mappings, '');
        });

        it('should name the source map after a hashed css file', async () => {
            await Compiler.build().compile({entries: [entry(true, '[name].[hash].css')]});

            // Same hash as without source maps: the comment is not part of it
            assert.equal(await exists('test/compile/css/v1/test.704c8bb7.css'), true);
            assert.equal(await exists('test/compile/css/v1/test.704c8bb7.css.map'), true);
            assert.ok((await readFile('test/compile/css/v1/test.704c8bb7.css', 'utf-8'))
                .includes('/*# sourceMappingURL=test.704c8bb7.css.map */'));
        });

        it('should not write a source map when disabled, and remove an old one', async () => {
            await Compiler.build().compile({entries: [entry(true)]});
            assert.equal(await exists('test/compile/css/v1/test.css.map'), true);

            await Compiler.build().compile({entries: [entry(false)]});
            assert.equal(await exists('test/compile/css/v1/test.css.map'), false);
            assert.doesNotMatch(await readFile('test/compile/css/v1/test.css', 'utf-8'), /sourceMappingURL/);
        });

        it('should remove the source map with its css when the source is deleted', async () => {
            await Compiler.build().compile({entries: [entry(true)]});
            assert.equal(await exists('test/compile/css/v1/test.css.map'), true);

            await unlink('test/compile/scss/test.scss');
            await Compiler.build().compile({entries: [entry(true)]});

            assert.equal(await exists('test/compile/css/v1/test.css'), false);
            assert.equal(await exists('test/compile/css/v1/test.css.map'), false);
        });

        it('should remove the source map with its css when the source is deleted in watch mode', async () => {
            const compiler = Compiler.build({
                watch: true
            });

            try {
                await compiler.compile({entries: [entry(true)]});
                assert.equal(await exists('test/compile/css/v1/test.css.map'), true);

                await unlink('test/compile/scss/test.scss');

                await waitFor(async () => !await exists('test/compile/css/v1/test.css'), 'the css is deleted');
                assert.equal(await exists('test/compile/css/v1/test.css.map'), false);
            } finally {
                // Stop the watcher even if an assertion fails, so the test run can end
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
            assert.equal((first).length, 4);

            await writeFile('test/compile/scss/test.scss', scssContentChanged);
            await Compiler.build().compile({entries: [entry]});
            const second = await outputs();

            // test.<new hash>.css and its map replace the previous ones; test.theme.* is untouched
            assert.equal((second).length, 4);
            assert.deepEqual(second.filter(file => file.startsWith('test.theme.')), first.filter(file => file.startsWith('test.theme.')));
            assert.notDeepEqual(second.filter(file => !file.startsWith('test.theme.')), first.filter(file => !file.startsWith('test.theme.')));
            assert.equal((second.filter(file => /^test\.[0-9a-f]{8}\.css(\.map)?$/.test(file))).length, 2);
        });

        it('should remove the previous output of a file when its content changes in watch mode', async () => {
            const compiler = Compiler.build({
                watch: true
            });

            try {
                await compiler.compile({entries: [entry]});
                const first = await outputs();
                assert.equal(first.length, 2);

                await writeFile('test/compile/scss/test.scss', scssContentChanged);

                // The new outputs are written before the previous ones are removed
                await waitFor(async () => {
                    const current = await outputs();
                    return current.length === 2 && current.every(file => !first.includes(file));
                }, 'the hashed outputs are replaced');
            } finally {
                // Stop the watcher even if an assertion fails, so the test run can end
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
        assert.equal(await exists('test/compile/css/v1/app-test.css'), true);

        // A second run cleans the output directory: the generated file must survive it
        await Compiler.build().compile({entries});
        assert.equal(await exists('test/compile/css/v1/app-test.css'), true);

        // Once the source is deleted, the next run removes it
        await unlink('test/compile/scss/test.scss');
        await Compiler.build().compile({entries});
        assert.equal(await exists('test/compile/css/v1/app-test.css'), false);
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

        assert.equal(await exists('test/compile/css/v1'), true);
        assert.equal(await exists('test/compile/css/v1/test.704c8bb7.css'), true);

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