import {Compiler} from "../../src/compile/compile";
import {exists} from "../../src/util/fs";
import {unlink, rm, writeFile, mkdir, readFile} from "node:fs/promises";
import {Log} from "../../src/util/log";

const scssContent = `
    body {
      .my-class {
        color: #000000;
      }
    }
`;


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

        await new Promise(resolve => setTimeout(resolve, 1000));


        expect(await exists('test/compile/css/v1')).toBe(true);
        expect(await exists('test/compile/css/v1/test.44bd709f.css')).toBe(true);
        expect(await exists('test/compile/css/v1/2nd')).toBe(true);
        expect(await exists('test/compile/css/v1/2nd/test.44bd709f.css')).toBe(true);
        expect(await exists('test/compile/css/v1/2nd/3rd')).toBe(true);
        expect(await exists('test/compile/css/v1/2nd/3rd/test.44bd709f.css')).toBe(true);

        expect(await exists('test/compile/manifest.json')).toBe(true);

        let manifestContent = JSON.parse(await readFile('test/compile/manifest.json').then(buffer => buffer.toString()));

        expect(manifestContent['test/compile/scss/test']).toBe('test/compile/css/v1/test.44bd709f.css');
        expect(manifestContent['test/compile/scss/2nd/test']).toBe('test/compile/css/v1/2nd/test.44bd709f.css');
        expect(manifestContent['test/compile/scss/2nd/3rd/test']).toBe('test/compile/css/v1/2nd/3rd/test.44bd709f.css');

        await unlink('test/compile/scss/test.scss');

        await new Promise(resolve => setTimeout(resolve, 1000));

        expect(await exists('test/compile/scss/test.scss')).toBe(false);
        expect(await exists('test/compile/css/v1/test.44bd709f.css')).toBe(false);

        manifestContent = JSON.parse(await readFile('test/compile/manifest.json').then(buffer => buffer.toString()));
        expect(manifestContent['test/compile/scss/test']).toBe(undefined);
        expect(manifestContent['test/compile/scss/2nd/test']).toBe('test/compile/css/v1/2nd/test.44bd709f.css');
        expect(manifestContent['test/compile/scss/2nd/3rd/test']).toBe('test/compile/css/v1/2nd/3rd/test.44bd709f.css');

        await compiler.stop();
    });

    it('should remove nested css and its manifest entry on delete nested scss file', async () => {
        const compiler = Compiler.build({
            watch: true,
        });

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

        try {
            // Let the watcher finish its initial scan before deleting the file
            await new Promise(resolve => setTimeout(resolve, 1000));
            await unlink('test/compile/scss/2nd/test.scss');
            await new Promise(resolve => setTimeout(resolve, 1000));

            expect(await exists('test/compile/css/v1/2nd/test.44bd709f.css')).toBe(false);
            expect(await exists('test/compile/css/v1/test.44bd709f.css')).toBe(true);
            expect(await exists('test/compile/css/v1/2nd/3rd/test.44bd709f.css')).toBe(true);

            const manifestContent = JSON.parse(await readFile('test/compile/manifest.json').then(buffer => buffer.toString()));
            expect(manifestContent).toEqual({
                'test/compile/scss/test': 'test/compile/css/v1/test.44bd709f.css',
                'test/compile/scss/2nd/3rd/test': 'test/compile/css/v1/2nd/3rd/test.44bd709f.css',
            });
        } finally {
            // Stop the watcher even if an assertion fails, so Jest can exit
            await compiler.stop();
        }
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

        expect(JSON.parse(await readFile('test/compile/manifest.json', 'utf-8'))).toEqual({
            'test/compile/scss/2nd/test': 'test/compile/css/v1/2nd/test.css',
            'test/compile/scss/2nd/3rd/test': 'test/compile/css/v1/2nd/3rd/test.css',
        });

        // Removing the source directory removes its output directory, and nothing is compiled in this run
        await rm('test/compile/scss/2nd', {recursive: true, force: true});
        await Compiler.build().compile(config);

        expect(await exists('test/compile/css/v1/2nd')).toBe(false);
        expect(JSON.parse(await readFile('test/compile/manifest.json', 'utf-8'))).toEqual({});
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

        expect(manifestContent).toEqual({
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