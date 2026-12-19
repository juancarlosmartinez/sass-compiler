import {afterEach, beforeEach, describe, it} from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {Options, readOwnVersion, UsageError} from "../../src/options/options";

// The tests run from the repository root (the compiled tests live in build/, so __dirname cannot be used)
const ownVersion = JSON.parse(fs.readFileSync(path.resolve('package.json'), 'utf-8')).version;

describe("Tests for compiler options", () => {

    it('should parse default options', () => {
        const originalArgv = process.argv;
        process.argv = [
            'node',
            'script.js',
        ];

        const options = Options.build();

        assert.equal(options.watch, false);
        assert.equal(options.verbose, false);
        assert.equal(options.config, undefined);

        process.argv = originalArgv;
    });

    it('should parse options with arguments', () => {
        const originalArgv = process.argv;
        process.argv = [
            'node',
            'script.js',
            '--config=config.json',
            '--watch',
            '--verbose'
        ];

        const options = Options.build();

        assert.equal(options.watch, true);
        assert.equal(options.verbose, true);
        assert.equal(options.config, 'config.json');

        process.argv = originalArgv;
    });

    describe('command line arguments', () => {
        it('should accept the value of --config after a space', () => {
            assert.equal(Options.build(['--config', 'config.js']).config, 'config.js');
        });

        it('should recognize --help, --version and their short forms', () => {
            assert.equal(Options.build(['--help']).help, true);
            assert.equal(Options.build(['-h']).help, true);
            assert.equal(Options.build(['--version']).version, true);
            assert.equal(Options.build(['-v']).version, true);

            const options = Options.build([]);
            assert.equal(options.help, false);
            assert.equal(options.version, false);
        });

        it('should accept the negated boolean options', () => {
            const options = Options.build(['--watch', '--no-watch', '--no-verbose']);

            assert.equal(options.watch, false);
            assert.equal(options.verbose, false);
        });

        for (const [args, message] of [
            [['--wacth'], /Unknown option '--wacth'/],
            [['styles.scss'], /Unexpected argument 'styles.scss'/],
            [['--config'], /Option '--config <value>' argument missing/],
            [['--watch=false'], /Option '--watch' does not take an argument/],
        ] as const) {
            it(`should reject ${args.join(' ')} pointing to the help`, () => {
                assert.throws(() => Options.build([...args]), (err: unknown) => {
                    assert.ok(err instanceof UsageError);
                    assert.match(err.message, message);
                    assert.match(err.message, /Run 'sass-compiler --help'/);
                    return true;
                });
            });
        }
    });

    describe('without the package.json of the library in the working directory', () => {
        let tmpDir: string;
        let originalCwd: string;
        let originalArgv: string[];

        beforeEach(() => {
            tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sass-compiler-options'));
            originalCwd = process.cwd();
            originalArgv = process.argv;
            process.chdir(tmpDir);
        });

        afterEach(() => {
            process.chdir(originalCwd);
            process.argv = originalArgv;
            fs.rmSync(tmpDir, {recursive: true, force: true});
        });

        it('should build the options when the working directory has no package.json', () => {
            process.argv = ['node', 'script.js', '--watch'];

            assert.equal(Options.build().watch, true);
        });

        it('should read its own version, not the one of the project in the working directory', () => {
            fs.writeFileSync(path.join(tmpDir, 'package.json'), JSON.stringify({name: 'my-app', version: '9.9.9'}));

            assert.equal(readOwnVersion(), ownVersion);
        });
    });

    describe('readOwnVersion', () => {
        let tmpDir: string;

        beforeEach(() => {
            tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sass-compiler-version'));
        });

        afterEach(() => {
            fs.rmSync(tmpDir, {recursive: true, force: true});
        });

        it('should skip the package.json of other packages and invalid ones on the way up', () => {
            const nested = path.join(tmpDir, 'node_modules', 'node-sass-compiler', 'dist', 'options');
            fs.mkdirSync(nested, {recursive: true});
            fs.writeFileSync(path.join(tmpDir, 'package.json'), JSON.stringify({name: 'my-app', version: '9.9.9'}));
            fs.writeFileSync(path.join(tmpDir, 'node_modules', 'node-sass-compiler', 'package.json'), JSON.stringify({name: 'node-sass-compiler', version: '1.2.3'}));
            fs.writeFileSync(path.join(nested, '..', 'package.json'), '{ not json');

            assert.equal(readOwnVersion(nested), '1.2.3');
        });

        it('should return unknown when there is no package.json of the library', () => {
            fs.writeFileSync(path.join(tmpDir, 'package.json'), JSON.stringify({name: 'my-app', version: '9.9.9'}));

            assert.equal(readOwnVersion(tmpDir), 'unknown');
        });
    });
});
