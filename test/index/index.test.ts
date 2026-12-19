import {afterEach, beforeEach, describe, it} from "node:test";
import assert from "node:assert/strict";
import {mkdir, readFile, rm, writeFile} from "node:fs/promises";
import {Options} from "../../src/options/options";
import {exists} from "../../src/util/fs";
import {waitFor} from "../helpers/wait-for";

const scssContent = `
    body {
      .my-class {
        color: #000000;
      }
    }
`;

describe('Library API', () => {

    beforeEach(async () => {
        await mkdir('test/index/scss', {
            recursive: true
        });
        await writeFile('test/index/scss/test.scss', scssContent);
    });

    afterEach(async () => {
        await Promise.all([
            rm('test/index/scss', {
                recursive: true,
                force: true
            }),
            rm('test/index/css', {
                recursive: true,
                force: true
            })
        ]);
    });

    it('should not run the CLI when imported', async (t) => {
        const build = t.mock.method(Options, 'build');

        const library = await import('../../src/index.js');
        await new Promise(resolve => setTimeout(resolve, 100));

        assert.equal(build.mock.callCount(), 0);
        assert.equal(typeof library.compile, 'function');
        assert.equal(typeof library.CompileError, 'function');
    });

    it('should compile a configuration in any of the accepted formats', async () => {
        const {compile} = await import('../../src/index.js');

        await compile({
            entries: [
                {baseDir: 'test/index/scss', outputDir: 'test/index/css/a'},
                {baseDir: 'test/index/scss', outputConfig: {directory: 'test/index/css/b', filename: '[name].min.css'}},
            ],
        });

        assert.equal(await exists('test/index/css/a/test.css'), true);
        assert.equal(await exists('test/index/css/b/test.min.css'), true);
    });

    it('should compile every file but partials with the default filenames', async () => {
        const {compile} = await import('../../src/index.js');
        await writeFile('test/index/scss/_colors.scss', '$main: #ff0000;');
        await writeFile('test/index/scss/a.scss', '@use "colors";\n.a { color: colors.$main; }');
        await writeFile('test/index/scss/960-grid.scss', '.grid { width: 960px; }');

        await compile({entries: [{baseDir: 'test/index/scss', outputDir: 'test/index/css'}]});

        assert.equal(await exists('test/index/css/a.css'), true);
        assert.equal(await exists('test/index/css/960-grid.css'), true);
        assert.equal(await exists('test/index/css/test.css'), true);
        assert.equal(await exists('test/index/css/_colors.css'), false);
    });

    it('should not log unless verbose', async (t) => {
        const {compile} = await import('../../src/index.js');
        const consoleLog = t.mock.method(console, 'log', () => {});

        await compile({entries: [{baseDir: 'test/index/scss', outputDir: 'test/index/css'}]});
        assert.equal(consoleLog.mock.callCount(), 0);

        await compile({entries: [{baseDir: 'test/index/scss', outputDir: 'test/index/css'}]}, {verbose: true});
        assert.ok(consoleLog.mock.callCount() > 0);
    });

    it('should reject with a CompileError', async () => {
        const {compile, CompileError} = await import('../../src/index.js');

        await assert.rejects(compile({
            entries: [{baseDir: 'test/index/does-not-exist'}],
        }), CompileError);

        await writeFile('test/index/scss/broken.scss', 'body { color: red');
        await assert.rejects(compile({
            entries: [{baseDir: 'test/index/scss', outputDir: 'test/index/css'}],
        }), {message: '1 file(s) failed to compile in test/index/scss'});
    });

    it('should reject an invalid configuration before compiling, and warn about unknown keys', async (t) => {
        const {compile, CompileError} = await import('../../src/index.js');
        const consoleWarn = t.mock.method(console, 'warn', () => {});

        await assert.rejects(compile({
            // A JavaScript user can pass anything
            entries: [{baseDir: 'test/index/scss', outputDir: 'test/index/css', filenames: '*.scss' as unknown as RegExp}],
        }), (err: unknown) => {
            assert.ok(err instanceof CompileError);
            assert.equal(err.message,
                'Invalid configuration:\n  - entries[0].filenames must be a regular expression, got a string ("*.scss")');
            return true;
        });
        assert.equal(await exists('test/index/css'), false);

        await compile({entries: [{baseDir: 'test/index/scss', outputDir: 'test/index/css', minfy: true} as object]});
        assert.deepEqual(consoleWarn.mock.calls.map(call => call.arguments), [
            ['Warning: Unknown key entries[0].minfy is ignored: did you mean entries[0].minify?'],
        ]);
        assert.equal(await exists('test/index/css/test.css'), true);
    });

    it('should not leave watchers running when it rejects in watch mode', async () => {
        const {compile} = await import('../../src/index.js');
        const activeTimers = () => process.getActiveResourcesInfo().filter(resource => resource === 'Timeout').length;
        const timersBefore = activeTimers();

        await assert.rejects(compile({
            entries: [
                {baseDir: 'test/index/scss', outputDir: 'test/index/css'},
                {baseDir: 'test/index/does-not-exist'},
            ],
        }, {watch: true}), {message: /^Base directory not found: /});

        // Each entry's change queue polls with an interval: none must be left running. Chokidar does not cancel its
        // throttling timers on close, but they expire within a second.
        await waitFor(() => activeTimers() <= timersBefore, `no timers are left running (${timersBefore} before)`,
            {timeout: 2000});
    });

    it('should watch until stopped', async () => {
        const {compile} = await import('../../src/index.js');

        const compiler = await compile({
            entries: [{baseDir: 'test/index/scss', outputDir: 'test/index/css'}],
        }, {watch: true});

        try {
            assert.match(await readFile('test/index/css/test.css', 'utf-8'), /#000000/);

            await writeFile('test/index/scss/test.scss', scssContent.replace('#000000', '#ffffff'));

            await waitFor(async () => (await readFile('test/index/css/test.css', 'utf-8')).includes('#ffffff'),
                'the css is recompiled');
        } finally {
            await compiler.stop();
        }
    });
});
