import {afterEach, beforeEach, describe, it} from "node:test";
import assert from "node:assert/strict";
import {mkdir, rm, writeFile} from "node:fs/promises";
import {exists} from "../../src/util/fs";
import {waitFor} from "../helpers/wait-for";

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
        await writeFile('test/cli/scss/Main.scss', scssContent);
    });

    it('should compile with the configuration given in --config', async () => {
        const originalArgv = process.argv;
        process.argv = [
            'node',
            'script.js',
            '--config=test/cli/config.js',
            '--verbose'
        ];

        try {
            // Importing the CLI runs it, without waiting for it to finish
            await import('../../src/cli.js');
            await waitFor(() => exists('test/cli/scss/Main.css'), 'the CLI compiles the file');
        } finally {
            process.argv = originalArgv;
        }

        // The configuration only compiles files starting with an uppercase letter, next to their sources
        assert.equal(await exists('test/cli/scss/test.css'), false);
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
