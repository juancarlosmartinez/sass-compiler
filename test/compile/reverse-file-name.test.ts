import {describe, it} from "node:test";
import assert from "node:assert/strict";
import {EntryCompiler} from "../../src/compile/entry-compiler";

const buildEntry = (filename: string): EntryCompiler => EntryCompiler.build({
    baseDir: 'test/compile/scss',
    outputConfig: {
        directory: 'test/compile/css/v1',
        filename,
    },
    filenames: /\.s[ca]ss$/
});

describe('buildReverseOutputFileName', () => {

    it('devuelve el nombre .scss cuando el filename es simple', () => {
        assert.equal(buildEntry('[name].css')['getBaseName']('archivo.css'), 'archivo');
    });

    it('devuelve el nombre .scss cuando el filename es con hash', () => {
        assert.equal(buildEntry('[name].[hash].css')['getBaseName']('archivo.1234abcd.css'), 'archivo');
    });

    for (const [template, file, name] of [
        ['app-[name].css', 'app-main.css', 'main'],
        ['[name].min.css', 'main.min.css', 'main'],
        ['[hash]-[name].css', 'deadbeef-main.css', 'main'],
        ['[name].[hash].css', 'main.theme.1234abcd.css', 'main.theme'],
        ['[name]-[name].css', 'main-main.css', 'main'],
        ['[name].css', 'main.css.map', 'main'],
        ['[name].[hash].css', 'main.1234abcd.css.map', 'main'],
    ]) {
        it(`con la plantilla ${template}, ${file} se genera a partir de ${name}`, () => {
            assert.equal(buildEntry(template)['getBaseName'](file), name);
        });
    }

    for (const [template, file] of [
        ['[name].[hash].css', 'archivo.css'],
        ['[name].[hash].css', 'archivo.notahash.css'],
        ['app-[name].css', 'main.css'],
        ['[name]-[name].css', 'main-other.css'],
        ['bundle.css', 'bundle.css'],
    ]) {
        it(`con la plantilla ${template}, ${file} no se ha generado a partir de ningún fuente`, () => {
            assert.equal(buildEntry(template)['getBaseName'](file), null);
        });
    }

    for (const template of [
        '[name].css',
        'app-[name].css',
        '[name].[hash].css',
        '[hash]-[name].css',
        '[name].[hash].min.css',
    ]) {
        it(`getBaseName es el inverso de buildOutputFileName con la plantilla ${template}`, () => {
            const entry = buildEntry(template);
            const output = entry['buildOutputFileName']('/src/scss/main.theme.scss', '.a { color: red; }');

            assert.equal(entry['getBaseName'](output), 'main.theme');
        });
    }
});
