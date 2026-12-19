import path from "node:path";
import {loader} from "../../src/config/config";
import {CompileError} from "../../src/compile/compile-error";
import {Log} from "../../src/util/log";

describe("Tests for compiler configuration", () => {

    beforeEach(() => {
        Log.init({});
    });

    it('should load the default configuration', async () => {
        const config = await loader({});

        expect(config.entries.length).toBe(1);
        expect(config.entries[0].baseDir).toBe('.');
        expect(config.entries[0].outputConfig.directory).toBe('.');
        expect(config.entries[0].filenames.source).toBe('^[a-zA-Z].+\\.(scss|sass)$');
    });

    it('should load the empty user configuration', async () => {
        const config = await loader({
            config: 'test/config/test-config.js'
        });

        expect(config.entries.length).toBe(1);
        expect(config.entries[0].baseDir).toBe('.');
        expect(config.entries[0].outputConfig.directory).toBe('.');
        expect(config.entries[0].filenames.source).toBe('^[a-zA-Z].+\\.(scss|sass)$');
    });

    it('should load the user configuration with an empty entry array', async () => {
        const config = await loader({
            config: 'test/config/test-config-2.js'
        });

        expect(config.entries.length).toBe(1);
        expect(config.entries[0].baseDir).toBe('.');
        expect(config.entries[0].outputConfig.directory).toBe('.');
        expect(config.entries[0].filenames.source).toBe('^[a-zA-Z].+\\.(scss|sass)$');
    });

    it('should load the user configuration with few entries', async () => {
        const config = await loader({
            config: 'test/config/test-config-3.js'
        });

        expect(config.entries.sort().length).toBe(4);

        expect(config.entries[0].baseDir).toBe('test/fixtures');
        expect(config.entries[0].outputConfig.directory).toBe('test/fixtures');
        expect(config.entries[0].filenames.source).toBe('^[a-zA-Z].+\\.(scss|sass)$');

        expect(config.entries[1].baseDir).toBe('.');
        expect(config.entries[1].outputConfig.directory).toBe('test/css');
        expect(config.entries[1].filenames.source).toBe('^[a-zA-Z].+\\.(scss|sass)$');

        expect(config.entries[2].baseDir).toBe('test/fixtures');
        expect(config.entries[2].outputConfig.directory).toBe('test/css');
        expect(config.entries[2].filenames.source).toBe('^[A-Z].+\\.(scss|sass)$');

        expect(config.entries[3].baseDir).toBe('.');
        expect(config.entries[3].outputConfig.directory).toBe('.');
        expect(config.entries[3].filenames.source).toBe('^[a-zA-Z].+\\.(scss|sass)$');
    });

    it('should load the alternative format (outputDir + output)', async () => {
        const config = await loader({
            config: 'test/config/test-config-5.js'
        });

        expect(config.entries.length).toBe(1);
        expect(config.entries[0].baseDir).toBe('test/fixtures');
        expect(config.entries[0].outputConfig).toEqual({
            directory: 'test/css',
            filename: '[name].[hash].css',
            manifest: {
                path: 'test',
            },
        });
        expect(config.entries[0].filenames.source).toBe('^[a-zA-Z].+\\.(scss|sass)$');
    });

    it('should apply the top-level output and give precedence to outputConfig', async () => {
        const config = await loader({
            config: 'test/config/test-config-6.js'
        });

        expect(config.entries.length).toBe(2);

        expect(config.entries[0].outputConfig).toEqual({
            directory: 'test/a-css',
            filename: '[name].min.css',
            manifest: {
                path: 'test',
                filename: 'assets.json',
            },
        });
        expect(config.entries[0].minify).toBeUndefined();
        expect(config.entries[0].sourceMap).toBeUndefined();

        expect(config.entries[1].outputConfig).toEqual({
            directory: 'test/b-css',
            filename: '[name].css',
            manifest: {
                path: 'test',
                filename: 'assets.json',
            },
        });
        expect(config.entries[1].minify).toBe(false);
        expect(config.entries[1].sourceMap).toBe(true);
    });

    it('should fill the filename when outputConfig is partial', async () => {
        const config = await loader({
            config: 'test/config/test-config-3.js'
        });

        expect(config.entries[1].outputConfig.filename).toBe('[name].css');
    });

    it('should fail to load the user configuration with invalid entry', async () => {
        const promise = loader({
            config: 'test/config/test-config-4.js'
        });

        await expect(promise).rejects.toBeInstanceOf(CompileError);
        await expect(promise).rejects.toThrow('Configuration file not found: test/config/test-config-4.js');
    });

    it('should load the user configuration from an absolute path', async () => {
        const config = await loader({
            config: path.resolve('test/config/test-config-3.js')
        });

        expect(config.entries.length).toBe(4);
        expect(config.entries[0].baseDir).toBe('test/fixtures');
    });

    it('should fail to load a missing configuration from an absolute path', async () => {
        const missing = path.resolve('test/config/test-config-4.js');

        await expect(loader({
            config: missing
        })).rejects.toThrow(`Configuration file not found: ${missing}`);
    });
});