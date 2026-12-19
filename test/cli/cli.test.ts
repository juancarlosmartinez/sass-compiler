import {mkdir, rm, writeFile} from "node:fs/promises";

const scssContent = `
    body {
      .my-class {
        color: #000000;
      }
    }
`;

describe('CLI', () => {

    beforeEach(async () => {
        await mkdir('test/cli/scss', {
            recursive: true
        });
        await writeFile('test/cli/scss/test.scss', scssContent);
    })

    it('should init compiler', async () => {
        const originalArgv = process.argv;
        process.argv = [
            'node',
            'script.js',
            '--config=test/cli/config.js',
            '--verbose'
        ];

        await import('../../src/cli');
        await new Promise(resolve => setTimeout(resolve, 1000));

        process.argv = originalArgv
    });

    afterEach(async () => {
        await Promise.all([
            rm('test/cli/scss', {
                recursive: true,
                force: true
            }),
            rm('test/cli/css', {
                recursive: true,
                force: true
            })
        ]);
    });
});