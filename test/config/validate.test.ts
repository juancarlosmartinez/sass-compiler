import {describe, it} from "node:test";
import assert from "node:assert/strict";
import {validateConfig} from "../../src/config/validate";

describe("Validation of the configuration", () => {

    it('should accept every documented key, in both formats', () => {
        const result = validateConfig({
            output: {filename: '[name].min.css', manifest: {path: 'public', filename: 'assets.json'}},
            entries: [
                {
                    baseDir: 'scss',
                    outputConfig: {directory: 'css', filename: '[name].[hash].css', manifest: {path: 'public'}},
                    filenames: /^main\.scss$/,
                    minify: false,
                    sourceMap: true,
                },
                {baseDir: 'other', outputDir: 'other-css', output: {filename: '[name].css'}},
                {},
            ],
        });

        assert.deepEqual(result, {errors: [], warnings: []});
    });

    it('should accept an empty configuration and missing values', () => {
        assert.deepEqual(validateConfig({}), {errors: [], warnings: []});
        assert.deepEqual(validateConfig({entries: []}), {errors: [], warnings: []});
        assert.deepEqual(validateConfig({entries: [{baseDir: undefined, minify: null, output: null}]}),
            {errors: [], warnings: []});
    });

    it('should warn about unknown keys, at any level', () => {
        const {errors, warnings} = validateConfig({
            entries: [{input: 'scss', output: {dir: 'css'}}],
            outputs: {},
        });

        assert.deepEqual(errors, []);
        assert.deepEqual(warnings, [
            'Unknown key entries[0].input is ignored: expected one of baseDir, outputConfig, outputDir, output, '
            + 'filenames, minify, sourceMap',
            'Unknown key entries[0].output.dir is ignored: expected one of filename, manifest',
            'Unknown key outputs is ignored: did you mean output?',
        ]);
    });

    it('should suggest the key a misspelled one was meant to be', () => {
        const {warnings} = validateConfig({
            entries: [{basedir: 'scss', outputdir: 'css', fileNames: /x/, sourcemap: true, outputConfig: {directry: 'css'}}],
        });

        assert.deepEqual(warnings, [
            'Unknown key entries[0].basedir is ignored: did you mean entries[0].baseDir?',
            'Unknown key entries[0].outputdir is ignored: did you mean entries[0].outputDir?',
            'Unknown key entries[0].fileNames is ignored: did you mean entries[0].filenames?',
            'Unknown key entries[0].sourcemap is ignored: did you mean entries[0].sourceMap?',
            'Unknown key entries[0].outputConfig.directry is ignored: did you mean entries[0].outputConfig.directory?',
        ]);
    });

    it('should warn about booleans of another type, which are still converted', () => {
        const {errors, warnings} = validateConfig({entries: [{minify: 'false', sourceMap: 1}]});

        assert.deepEqual(errors, []);
        assert.deepEqual(warnings, [
            'entries[0].minify should be a boolean, got a string ("false"): it is taken as true',
            'entries[0].sourceMap should be a boolean, got a number (1): it is taken as true',
        ]);
    });

    it('should reject values of the wrong type', () => {
        const {errors, warnings} = validateConfig({
            output: 'css',
            entries: [
                {
                    baseDir: 42,
                    outputConfig: 'css',
                    outputDir: ['css'],
                    output: {filename: () => 'main.css', manifest: 'manifest.json'},
                    filenames: '*.scss',
                },
                'scss',
                /scss/,
            ],
        });

        assert.deepEqual(warnings, []);
        assert.deepEqual(errors, [
            'output must be an object, got a string ("css")',
            'entries[0].baseDir must be a string, got a number (42)',
            'entries[0].outputConfig must be an object, got a string ("css")',
            'entries[0].outputDir must be a string, got an array',
            'entries[0].output.filename must be a string, got a function',
            'entries[0].output.manifest must be an object, got a string ("manifest.json")',
            'entries[0].filenames must be a regular expression, got a string ("*.scss")',
            'entries[1] must be an object, got a string ("scss")',
            'entries[2] must be an object, got a regular expression',
        ]);
    });

    it('should require the path of a manifest', () => {
        const {errors} = validateConfig({
            output: {manifest: {filename: 'assets.json'}},
            entries: [{outputConfig: {manifest: {path: null}}}],
        });

        assert.deepEqual(errors, [
            'output.manifest.path is required',
            'entries[0].outputConfig.manifest.path is required',
        ]);
    });

    it('should reject a configuration that is not an object', () => {
        for (const [config, description] of [
            [undefined, 'nothing'],
            [null, 'null'],
            [[], 'an array'],
            ['scss', 'a string ("scss")'],
            [() => ({}), 'a function'],
        ]) {
            assert.deepEqual(validateConfig(config), {
                errors: [`The configuration must be an object, got ${description}`],
                warnings: [],
            });
        }
    });

    it('should reject entries that are not an array', () => {
        assert.deepEqual(validateConfig({entries: {baseDir: 'scss'}}).errors, ['entries must be an array, got an object']);
    });
});
