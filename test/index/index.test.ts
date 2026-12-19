import {mkdir, readFile, rm, writeFile} from "node:fs/promises";
import {Options} from "../../src/options/options";
import {exists} from "../../src/util/fs";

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
        jest.restoreAllMocks();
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

    it('should not run the CLI when imported', async () => {
        const build = jest.spyOn(Options, 'build');

        const library = await import('../../src/index');
        await new Promise(resolve => setTimeout(resolve, 100));

        expect(build).not.toHaveBeenCalled();
        expect(typeof library.compile).toBe('function');
        expect(typeof library.CompileError).toBe('function');
    });

    it('should compile a configuration in any of the accepted formats', async () => {
        const {compile} = await import('../../src/index');

        await compile({
            entries: [
                {baseDir: 'test/index/scss', outputDir: 'test/index/css/a'},
                {baseDir: 'test/index/scss', outputConfig: {directory: 'test/index/css/b', filename: '[name].min.css'}},
            ],
        });

        expect(await exists('test/index/css/a/test.css')).toBe(true);
        expect(await exists('test/index/css/b/test.min.css')).toBe(true);
    });

    it('should not log unless verbose', async () => {
        const {compile} = await import('../../src/index');
        const consoleLog = jest.spyOn(console, 'log').mockImplementation(() => {});

        await compile({entries: [{baseDir: 'test/index/scss', outputDir: 'test/index/css'}]});
        expect(consoleLog).not.toHaveBeenCalled();

        await compile({entries: [{baseDir: 'test/index/scss', outputDir: 'test/index/css'}]}, {verbose: true});
        expect(consoleLog).toHaveBeenCalled();
    });

    it('should reject with a CompileError', async () => {
        const {compile, CompileError} = await import('../../src/index');

        await expect(compile({
            entries: [{baseDir: 'test/index/does-not-exist'}],
        })).rejects.toBeInstanceOf(CompileError);

        await writeFile('test/index/scss/broken.scss', 'body { color: red');
        await expect(compile({
            entries: [{baseDir: 'test/index/scss', outputDir: 'test/index/css'}],
        })).rejects.toThrow('1 file(s) failed to compile in test/index/scss');
    });

    it('should not leave watchers running when it rejects in watch mode', async () => {
        const {compile} = await import('../../src/index');
        const activeTimers = () => process.getActiveResourcesInfo().filter(resource => resource === 'Timeout').length;
        const timersBefore = activeTimers();

        await expect(compile({
            entries: [
                {baseDir: 'test/index/scss', outputDir: 'test/index/css'},
                {baseDir: 'test/index/does-not-exist'},
            ],
        }, {watch: true})).rejects.toThrow(/^Base directory not found: /);

        // Each entry's change queue polls with an interval: none must be left running
        expect(activeTimers()).toBeLessThanOrEqual(timersBefore);
    });

    it('should watch until stopped', async () => {
        const {compile} = await import('../../src/index');

        const compiler = await compile({
            entries: [{baseDir: 'test/index/scss', outputDir: 'test/index/css'}],
        }, {watch: true});

        try {
            expect(await readFile('test/index/css/test.css', 'utf-8')).toContain('#000000');

            // Let the watcher finish its initial scan before changing the file
            await new Promise(resolve => setTimeout(resolve, 1000));
            await writeFile('test/index/scss/test.scss', scssContent.replace('#000000', '#ffffff'));
            await new Promise(resolve => setTimeout(resolve, 1000));

            expect(await readFile('test/index/css/test.css', 'utf-8')).toContain('#ffffff');
        } finally {
            await compiler.stop();
        }
    });
});
