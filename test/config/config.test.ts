import {afterEach, beforeEach, describe, it, mock} from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {loader, normalizeConfig, normalizeEntry, UserSassCompilerConfig} from "../../src/config/config";
import {CompileError} from "../../src/compile/compile-error";
import {Log} from "../../src/util/log";

const DEFAULT_FILENAMES = '^[^_.].*\\.(scss|sass)$';

describe("Tests for compiler configuration", () => {

    let consoleWarn: ReturnType<typeof mock.method>;

    beforeEach(() => {
        Log.init({});
        consoleWarn = mock.method(console, 'warn', () => {});
    });

    afterEach(() => {
        mock.restoreAll();
    });

    const warnings = () => consoleWarn.mock.calls.map(call => call.arguments[0]);

    it('should load the default configuration', async () => {
        const config = await loader({});

        assert.equal(config.entries.length, 1);
        assert.equal(config.entries[0].baseDir, '.');
        assert.equal(config.entries[0].outputConfig.directory, '.');
        assert.equal(config.entries[0].filenames.source, DEFAULT_FILENAMES);
    });

    it('should load the empty user configuration', async () => {
        const config = await loader({
            config: 'test/config/test-config.js'
        });

        assert.equal(config.entries.length, 1);
        assert.equal(config.entries[0].baseDir, '.');
        assert.equal(config.entries[0].outputConfig.directory, '.');
        assert.equal(config.entries[0].filenames.source, DEFAULT_FILENAMES);
    });

    it('should load the user configuration with an empty entry array', async () => {
        const config = await loader({
            config: 'test/config/test-config-2.js'
        });

        assert.equal(config.entries.length, 1);
        assert.equal(config.entries[0].baseDir, '.');
        assert.equal(config.entries[0].outputConfig.directory, '.');
        assert.equal(config.entries[0].filenames.source, DEFAULT_FILENAMES);
    });

    it('should load the user configuration with few entries', async () => {
        const config = await loader({
            config: 'test/config/test-config-3.js'
        });

        assert.equal(config.entries.sort().length, 4);

        assert.equal(config.entries[0].baseDir, 'test/fixtures');
        assert.equal(config.entries[0].outputConfig.directory, 'test/fixtures');
        assert.equal(config.entries[0].filenames.source, DEFAULT_FILENAMES);

        assert.equal(config.entries[1].baseDir, '.');
        assert.equal(config.entries[1].outputConfig.directory, 'test/css');
        assert.equal(config.entries[1].filenames.source, DEFAULT_FILENAMES);

        assert.equal(config.entries[2].baseDir, 'test/fixtures');
        assert.equal(config.entries[2].outputConfig.directory, 'test/css');
        assert.equal(config.entries[2].filenames.source, '^[A-Z].+\\.(scss|sass)$');

        assert.equal(config.entries[3].baseDir, '.');
        assert.equal(config.entries[3].outputConfig.directory, '.');
        assert.equal(config.entries[3].filenames.source, DEFAULT_FILENAMES);
    });

    it('should load the alternative format (outputDir + output)', async () => {
        const config = await loader({
            config: 'test/config/test-config-5.js'
        });

        assert.equal(config.entries.length, 1);
        assert.equal(config.entries[0].baseDir, 'test/fixtures');
        assert.deepEqual(config.entries[0].outputConfig, {
            directory: 'test/css',
            filename: '[name].[hash].css',
            manifest: {
                path: 'test',
            },
        });
        assert.equal(config.entries[0].filenames.source, DEFAULT_FILENAMES);
    });

    it('should apply the top-level output and give precedence to outputConfig', async () => {
        const config = await loader({
            config: 'test/config/test-config-6.js'
        });

        assert.equal(config.entries.length, 2);

        assert.deepEqual(config.entries[0].outputConfig, {
            directory: 'test/a-css',
            filename: '[name].min.css',
            manifest: {
                path: 'test',
                filename: 'assets.json',
            },
        });
        assert.equal(config.entries[0].minify, undefined);
        assert.equal(config.entries[0].sourceMap, undefined);

        assert.deepEqual(config.entries[1].outputConfig, {
            directory: 'test/b-css',
            filename: '[name].css',
            manifest: {
                path: 'test',
                filename: 'assets.json',
            },
        });
        assert.equal(config.entries[1].minify, false);
        assert.equal(config.entries[1].sourceMap, true);
    });

    it('should fill the filename when outputConfig is partial', async () => {
        const config = await loader({
            config: 'test/config/test-config-3.js'
        });

        assert.equal(config.entries[1].outputConfig.filename, '[name].css');
    });

    it('should fail to load the user configuration with invalid entry', async () => {
        const promise = loader({
            config: 'test/config/test-config-4.js'
        });

        await assert.rejects(promise, (err: unknown) => {
            assert.ok(err instanceof CompileError);
            assert.equal(err.message, 'Configuration file not found: test/config/test-config-4.js');
            return true;
        });
    });

    it('should load the user configuration from an absolute path', async () => {
        const config = await loader({
            config: path.resolve('test/config/test-config-3.js')
        });

        assert.equal(config.entries.length, 4);
        assert.equal(config.entries[0].baseDir, 'test/fixtures');
    });

    it('should fail to load a missing configuration from an absolute path', async () => {
        const missing = path.resolve('test/config/test-config-4.js');

        await assert.rejects(loader({
            config: missing
        }), {message: `Configuration file not found: ${missing}`});
    });

    it('should reject an invalid configuration with every error', () => {
        const config = {entries: [{baseDir: 42, outputConfig: 'css'}]} as unknown as UserSassCompilerConfig;

        assert.throws(() => normalizeConfig(config), (err: unknown) => {
            assert.ok(err instanceof CompileError);
            assert.equal(err.message, 'Invalid configuration:\n'
                + '  - entries[0].baseDir must be a string, got a number (42)\n'
                + '  - entries[0].outputConfig must be an object, got a string ("css")');
            return true;
        });
    });

    it('should warn about unknown keys and still load the configuration', () => {
        const config = normalizeConfig({entries: [{baseDir: 'scss', outDir: 'css'}]} as unknown as UserSassCompilerConfig);

        assert.equal(config.entries[0].baseDir, 'scss');
        assert.deepEqual(warnings(), [
            'Warning: Unknown key entries[0].outDir is ignored: expected one of baseDir, outputConfig, outputDir, '
            + 'output, filenames, minify, sourceMap',
        ]);
    });

    it('should reject a configuration file that exports something else than an object', async () => {
        await assert.rejects(loader({config: 'test/config/test-config-invalid.js'}),
            {message: 'Invalid configuration:\n  - The configuration must be an object, got an array'});
    });

    it('should use the default template for an empty filename', () => {
        for (const entry of [
            {baseDir: 'scss', outputConfig: {directory: 'css', filename: ''}},
            {baseDir: 'scss', outputDir: 'css', output: {filename: ''}},
        ]) {
            assert.equal(normalizeEntry(entry).outputConfig.filename, '[name].css');
        }
    });

    describe('default filenames', () => {
        for (const file of ['a.scss', 'main.scss', 'main.sass', '960-grid.scss', 'main.theme.scss']) {
            it(`should compile ${file}`, async () => {
                const {entries: [entry]} = await loader({});
                assert.equal(entry.filenames.test(file), true);
            });
        }

        for (const file of ['_vars.scss', '_a.sass', '.hidden.scss', 'main.css', 'main.scss.map']) {
            it(`should skip ${file}`, async () => {
                const {entries: [entry]} = await loader({});
                assert.equal(entry.filenames.test(file), false);
            });
        }
    });

    describe('module formats', () => {
        const entries = "[{baseDir: 'scss', outputDir: 'css'}]";
        let tmpDir: string;
        let originalCwd: string;

        // Each test gets its own directory: import() caches the modules by path
        beforeEach(() => {
            tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sass-compiler-config'));
            originalCwd = process.cwd();
        });

        afterEach(() => {
            process.chdir(originalCwd);
            fs.rmSync(tmpDir, {recursive: true, force: true});
        });

        const write = (file: string, content: string): string => {
            const filePath = path.join(tmpDir, file);
            fs.writeFileSync(filePath, content);
            return filePath;
        };

        const assertLoaded = (config: Awaited<ReturnType<typeof loader>>) => {
            // The other exports of the module, like `default` or `module.exports`, are not configuration keys
            assert.deepEqual(warnings(), []);
            assert.equal(config.entries.length, 1);
            assert.equal(config.entries[0].baseDir, 'scss');
            assert.equal(config.entries[0].outputConfig.directory, 'css');
        };

        for (const [description, file, content] of [
            ['a .mjs file with export default', 'config.mjs', `export default {entries: ${entries}};`],
            ['a .mjs file with named exports', 'config.mjs', `export const entries = ${entries};`],
            ['a .mjs file with top-level await', 'config.mjs',
                `const outputDir = await Promise.resolve('css');\nexport default {entries: [{baseDir: 'scss', outputDir}]};`],
            ['a .cjs file', 'config.cjs', `module.exports = {entries: ${entries}};`],
            // Node also exposes `entries` (and `module.exports`, in recent versions) as named exports
            ['a .cjs file with exports.entries', 'config.cjs', `exports.entries = ${entries};`],
            ['a CommonJS file compiled from an ES module', 'config.js',
                `Object.defineProperty(exports, '__esModule', {value: true});\nexports.default = {entries: ${entries}};`],
        ]) {
            it(`should load ${description}`, async () => {
                assertLoaded(await loader({config: write(file, content)}));
            });
        }

        it('should load a .js file with export default in a "type": "module" package', async () => {
            write('package.json', JSON.stringify({type: 'module'}));

            assertLoaded(await loader({config: write('sass-compiler.config.js', `export default {entries: ${entries}};`)}));
        });

        for (const file of ['sass-compiler.config.mjs', 'sass-compiler.config.cjs']) {
            it(`should find ${file} in the working directory`, async () => {
                const content = file.endsWith('.mjs') ? `export default {entries: ${entries}};` : `module.exports = {entries: ${entries}};`;
                write(file, content);
                process.chdir(tmpDir);

                assertLoaded(await loader({}));
            });
        }

        it('should prefer sass-compiler.config.js over the other default files', async () => {
            write('sass-compiler.config.js', `module.exports = {entries: ${entries}};`);
            write('sass-compiler.config.mjs', `export default {entries: [{baseDir: 'other', outputDir: 'other'}]};`);
            process.chdir(tmpDir);

            assertLoaded(await loader({}));
        });
    });
});
