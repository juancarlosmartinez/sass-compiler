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

    it('devuelve el nombre .scss cuando el filename es simple', async () => {
        expect(buildEntry('[name].css')['getBaseName']('archivo.css')).toBe('archivo');
    });

    it('devuelve el nombre .scss cuando el filename es con hash', async () => {
        expect(buildEntry('[name].[hash].css')['getBaseName']('archivo.1234abcd.css')).toBe('archivo');
    });

    it.each([
        ['app-[name].css', 'app-main.css', 'main'],
        ['[name].min.css', 'main.min.css', 'main'],
        ['[hash]-[name].css', 'deadbeef-main.css', 'main'],
        ['[name].[hash].css', 'main.theme.1234abcd.css', 'main.theme'],
        ['[name]-[name].css', 'main-main.css', 'main'],
        ['[name].css', 'main.css.map', 'main'],
        ['[name].[hash].css', 'main.1234abcd.css.map', 'main'],
    ])('con la plantilla %s, %s se genera a partir de %s', async (template, file, name) => {
        expect(buildEntry(template)['getBaseName'](file)).toBe(name);
    });

    it.each([
        ['[name].[hash].css', 'archivo.css'],
        ['[name].[hash].css', 'archivo.notahash.css'],
        ['app-[name].css', 'main.css'],
        ['[name]-[name].css', 'main-other.css'],
        ['bundle.css', 'bundle.css'],
    ])('con la plantilla %s, %s no se ha generado a partir de ningún fuente', async (template, file) => {
        expect(buildEntry(template)['getBaseName'](file)).toBeNull();
    });

    it.each([
        '[name].css',
        'app-[name].css',
        '[name].[hash].css',
        '[hash]-[name].css',
        '[name].[hash].min.css',
    ])('getBaseName es el inverso de buildOutputFileName con la plantilla %s', async (template) => {
        const entry = buildEntry(template);
        const output = entry['buildOutputFileName']('/src/scss/main.theme.scss', '.a { color: red; }');

        expect(entry['getBaseName'](output)).toBe('main.theme');
    });
});
