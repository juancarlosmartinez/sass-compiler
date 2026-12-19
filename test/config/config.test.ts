import {beforeEach, describe, it} from "node:test";
import assert from "node:assert/strict";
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

        assert.equal(config.entries.length, 1);
        assert.equal(config.entries[0].baseDir, '.');
        assert.equal(config.entries[0].outputConfig.directory, '.');
        assert.equal(config.entries[0].filenames.source, '^[a-zA-Z].+\\.(scss|sass)$');
    });

    it('should load the empty user configuration', async () => {
        const config = await loader({
            config: 'test/config/test-config.js'
        });

        assert.equal(config.entries.length, 1);
        assert.equal(config.entries[0].baseDir, '.');
        assert.equal(config.entries[0].outputConfig.directory, '.');
        assert.equal(config.entries[0].filenames.source, '^[a-zA-Z].+\\.(scss|sass)$');
    });

    it('should load the user configuration with an empty entry array', async () => {
        const config = await loader({
            config: 'test/config/test-config-2.js'
        });

        assert.equal(config.entries.length, 1);
        assert.equal(config.entries[0].baseDir, '.');
        assert.equal(config.entries[0].outputConfig.directory, '.');
        assert.equal(config.entries[0].filenames.source, '^[a-zA-Z].+\\.(scss|sass)$');
    });

    it('should load the user configuration with few entries', async () => {
        const config = await loader({
            config: 'test/config/test-config-3.js'
        });

        assert.equal(config.entries.sort().length, 4);

        assert.equal(config.entries[0].baseDir, 'test/fixtures');
        assert.equal(config.entries[0].outputConfig.directory, 'test/fixtures');
        assert.equal(config.entries[0].filenames.source, '^[a-zA-Z].+\\.(scss|sass)$');

        assert.equal(config.entries[1].baseDir, '.');
        assert.equal(config.entries[1].outputConfig.directory, 'test/css');
        assert.equal(config.entries[1].filenames.source, '^[a-zA-Z].+\\.(scss|sass)$');

        assert.equal(config.entries[2].baseDir, 'test/fixtures');
        assert.equal(config.entries[2].outputConfig.directory, 'test/css');
        assert.equal(config.entries[2].filenames.source, '^[A-Z].+\\.(scss|sass)$');

        assert.equal(config.entries[3].baseDir, '.');
        assert.equal(config.entries[3].outputConfig.directory, '.');
        assert.equal(config.entries[3].filenames.source, '^[a-zA-Z].+\\.(scss|sass)$');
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
        assert.equal(config.entries[0].filenames.source, '^[a-zA-Z].+\\.(scss|sass)$');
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
});