import {afterEach, beforeEach, describe, it} from "node:test";
import assert from "node:assert/strict";
import {Compiler} from "../../src/compile/compile";
import {EntryCompiler} from "../../src/compile/entry-compiler";
import {exists} from "../../src/util/fs";
import {unlink, rm, writeFile, mkdir, readFile} from "node:fs/promises";
import {Log} from "../../src/util/log";
import {waitFor} from "../helpers/wait-for";

const scssContent = `
    body {
      .my-class {
        color: #000000;
      }
    }
`;


const readManifest = async () => JSON.parse(await readFile('test/compile/manifest.json', 'utf-8'));

describe('Compiler', () => {

    beforeEach(async () => {
        Log.init({
            verbose: true
        });
        await mkdir('test/compile/scss/2nd/3rd', {
            recursive: true
        });
        await writeFile('test/compile/scss/test.scss', scssContent);
        await writeFile('test/compile/scss/2nd/test.scss', scssContent);
        await writeFile('test/compile/scss/2nd/3rd/test.scss', scssContent);

    });


    it('should generate css files with custom output filename', async () => {
        const compiler = Compiler.build({
            watch: true,
        });

        try {
            await compiler.compile({
                entries: [{
                    baseDir: 'test/compile/scss',
                    outputConfig: {
                        directory: 'test/compile/css/v1',
                        filename: '[name].[hash].css',
                        manifest: {
                            path: 'test/compile'
                        }
                    },
                    filenames: /\.scss$/
                }],
            });

            assert.equal(await exists('test/compile/css/v1'), true);
            assert.equal(await exists('test/compile/css/v1/test.44bd709f.css'), true);
            assert.equal(await exists('test/compile/css/v1/2nd'), true);
            assert.equal(await exists('test/compile/css/v1/2nd/test.44bd709f.css'), true);
            assert.equal(await exists('test/compile/css/v1/2nd/3rd'), true);
            assert.equal(await exists('test/compile/css/v1/2nd/3rd/test.44bd709f.css'), true);

            assert.deepEqual(await readManifest(), {
                'test/compile/scss/test': 'test/compile/css/v1/test.44bd709f.css',
                'test/compile/scss/2nd/test': 'test/compile/css/v1/2nd/test.44bd709f.css',
                'test/compile/scss/2nd/3rd/test': 'test/compile/css/v1/2nd/3rd/test.44bd709f.css',
            });

            await unlink('test/compile/scss/test.scss');

            // The manifest is saved after the css is deleted
            await waitFor(async () => (await readManifest())['test/compile/scss/test'] === undefined,
                'the manifest entry is removed');
            assert.equal(await exists('test/compile/css/v1/test.44bd709f.css'), false);
            assert.deepEqual(await readManifest(), {
                'test/compile/scss/2nd/test': 'test/compile/css/v1/2nd/test.44bd709f.css',
                'test/compile/scss/2nd/3rd/test': 'test/compile/css/v1/2nd/3rd/test.44bd709f.css',
            });
        } finally {
            // Stop the watcher even if an assertion fails, so the test run can end
            await compiler.stop();
        }
    });

    it('should remove nested css and its manifest entry on delete nested scss file', async () => {
        const compiler = Compiler.build({
            watch: true,
        });

        try {
            await compiler.compile({
                entries: [{
                    baseDir: 'test/compile/scss',
                    outputConfig: {
                        directory: 'test/compile/css/v1',
                        filename: '[name].[hash].css',
                        manifest: {
                            path: 'test/compile'
                        }
                    },
                    filenames: /\.scss$/
                }],
            });

            await unlink('test/compile/scss/2nd/test.scss');

            await waitFor(async () => (await readManifest())['test/compile/scss/2nd/test'] === undefined,
                'the manifest entry is removed');
            assert.equal(await exists('test/compile/css/v1/2nd/test.44bd709f.css'), false);
            assert.equal(await exists('test/compile/css/v1/test.44bd709f.css'), true);
            assert.equal(await exists('test/compile/css/v1/2nd/3rd/test.44bd709f.css'), true);

            assert.deepEqual(await readManifest(), {
                'test/compile/scss/test': 'test/compile/css/v1/test.44bd709f.css',
                'test/compile/scss/2nd/3rd/test': 'test/compile/css/v1/2nd/3rd/test.44bd709f.css',
            });
        } finally {
            // Stop the watcher even if an assertion fails, so the test run can end
            await compiler.stop();
        }
    });

    it('should remove the manifest entries of a removed directory', async () => {
        const compiler = Compiler.build({
            watch: true,
        });

        try {
            await compiler.compile({
                entries: [{
                    baseDir: 'test/compile/scss',
                    outputConfig: {
                        directory: 'test/compile/css/v1',
                        filename: '[name].[hash].css',
                        manifest: {
                            path: 'test/compile'
                        }
                    },
                    filenames: /\.scss$/
                }],
            });

            await rm('test/compile/scss/2nd', {recursive: true});

            await waitFor(async () => Object.keys(await readManifest()).length === 1, 'the manifest entries are removed');
            assert.deepEqual(await readManifest(), {
                'test/compile/scss/test': 'test/compile/css/v1/test.44bd709f.css',
            });
            assert.equal(await exists('test/compile/css/v1/2nd'), false);
        } finally {
            await compiler.stop();
        }
    });

    it('should keep an extension in a directory name in the manifest key', async () => {
        await mkdir('test/compile/scss/themes.scss', {recursive: true});
        await writeFile('test/compile/scss/themes.scss/dark.scss', scssContent);
        const compiler = Compiler.build({
            watch: true,
        });

        try {
            await compiler.compile({
                entries: [{
                    baseDir: 'test/compile/scss',
                    outputConfig: {
                        directory: 'test/compile/css/v1',
                        filename: '[name].css',
                        manifest: {
                            path: 'test/compile'
                        }
                    },
                    filenames: /\.scss$/
                }],
            });
            assert.equal((await readManifest())['test/compile/scss/themes.scss/dark'], 'test/compile/css/v1/themes.scss/dark.css');

            await unlink('test/compile/scss/themes.scss/dark.scss');

            await waitFor(async () => !('test/compile/scss/themes.scss/dark' in await readManifest()), 'the manifest entry is removed');
        } finally {
            await compiler.stop();
        }
    });

    it('should build its own manifest when compiled without a Compiler', async () => {
        await EntryCompiler.build({
            baseDir: 'test/compile/scss',
            outputConfig: {
                directory: 'test/compile/css/v1',
                filename: '[name].css',
                manifest: {
                    path: 'test/compile'
                }
            },
            filenames: /\.scss$/
        }).compile();

        assert.deepEqual(await readManifest(), {
            'test/compile/scss/test': 'test/compile/css/v1/test.css',
            'test/compile/scss/2nd/test': 'test/compile/css/v1/2nd/test.css',
            'test/compile/scss/2nd/3rd/test': 'test/compile/css/v1/2nd/3rd/test.css',
        });
    });

    it('should not keep entries of removed files when nothing is compiled', async () => {
        const config = {
            entries: [{
                baseDir: 'test/compile/scss',
                outputConfig: {
                    directory: 'test/compile/css/v1',
                    filename: '[name].css',
                    manifest: {
                        path: 'test/compile'
                    }
                },
                filenames: /\.scss$/
            }],
        };

        // Only nested files: the whole output lives in a subdirectory
        await unlink('test/compile/scss/test.scss');
        await Compiler.build().compile(config);

        assert.deepEqual(JSON.parse(await readFile('test/compile/manifest.json', 'utf-8')), {
            'test/compile/scss/2nd/test': 'test/compile/css/v1/2nd/test.css',
            'test/compile/scss/2nd/3rd/test': 'test/compile/css/v1/2nd/3rd/test.css',
        });

        // Removing the source directory removes its output directory, and nothing is compiled in this run
        await rm('test/compile/scss/2nd', {recursive: true, force: true});
        await Compiler.build().compile(config);

        assert.equal(await exists('test/compile/css/v1/2nd'), false);
        assert.deepEqual(JSON.parse(await readFile('test/compile/manifest.json', 'utf-8')), {});
    });

    it('should share the manifest between entries that use the same file', async () => {
        await mkdir('test/compile/scss-other', {
            recursive: true
        });
        await writeFile('test/compile/scss-other/other.scss', scssContent);

        const compiler = Compiler.build();
        const manifest = {
            path: 'test/compile'
        };

        await compiler.compile({
            entries: [{
                baseDir: 'test/compile/scss',
                outputConfig: {
                    directory: 'test/compile/css/v1',
                    filename: '[name].css',
                    manifest,
                },
                filenames: /\.scss$/
            }, {
                baseDir: 'test/compile/scss-other',
                outputConfig: {
                    directory: 'test/compile/css/other',
                    filename: '[name].css',
                    manifest,
                },
                filenames: /\.scss$/
            }],
        });

        const manifestContent = JSON.parse(await readFile('test/compile/manifest.json').then(buffer => buffer.toString()));

        assert.deepEqual(manifestContent, {
            'test/compile/scss/test': 'test/compile/css/v1/test.css',
            'test/compile/scss/2nd/test': 'test/compile/css/v1/2nd/test.css',
            'test/compile/scss/2nd/3rd/test': 'test/compile/css/v1/2nd/3rd/test.css',
            'test/compile/scss-other/other': 'test/compile/css/other/other.css',
        });

        await compiler.stop();
    });

    afterEach(async () => {
        await Promise.all([
            rm('test/compile/scss-other', {
                recursive: true,
                force: true
            }),
            rm('test/compile/scss', {
                recursive: true,
                force: true
            }),
            rm('test/compile/css', {
                recursive: true,
                force: true
            }),
            unlink('test/compile/manifest.json').catch(() => {
                // Ignore if file does not exist
            }),
            unlink('test/compile/manifest.json.lock').catch(() => {
                // Ignore if file does not exist
            })
        ]);
    });
});