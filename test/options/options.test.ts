import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {Options, readOwnVersion} from "../../src/options/options";

const ownVersion = JSON.parse(fs.readFileSync(path.join(__dirname, '..', '..', 'package.json'), 'utf-8')).version;

describe("Tests for compiler options", () => {

    it('should parse default options', async () => {
        const originalArgv = process.argv;
        process.argv = [
            'node',
            'script.js',
        ];

        const options = Options.build();

        expect(options.watch).toBe(false);
        expect(options.verbose).toBe(false);
        expect(options.config).toBe(undefined);

        process.argv = originalArgv;
    });

    it('should parse options with arguments', async () => {
        const originalArgv = process.argv;
        process.argv = [
            'node',
            'script.js',
            '--config=config.json',
            '--watch',
            '--verbose'
        ];

        const options = Options.build();

        expect(options.watch).toBe(true);
        expect(options.verbose).toBe(true);
        expect(options.config).toBe('config.json');

        process.argv = originalArgv;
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

        it('should build the options when the working directory has no package.json', async () => {
            process.argv = ['node', 'script.js', '--watch'];

            expect(Options.build().watch).toBe(true);
        });

        it('should read its own version, not the one of the project in the working directory', async () => {
            fs.writeFileSync(path.join(tmpDir, 'package.json'), JSON.stringify({name: 'my-app', version: '9.9.9'}));

            expect(readOwnVersion()).toBe(ownVersion);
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

        it('should skip the package.json of other packages and invalid ones on the way up', async () => {
            const nested = path.join(tmpDir, 'node_modules', 'node-sass-compiler', 'dist', 'options');
            fs.mkdirSync(nested, {recursive: true});
            fs.writeFileSync(path.join(tmpDir, 'package.json'), JSON.stringify({name: 'my-app', version: '9.9.9'}));
            fs.writeFileSync(path.join(tmpDir, 'node_modules', 'node-sass-compiler', 'package.json'), JSON.stringify({name: 'node-sass-compiler', version: '1.2.3'}));
            fs.writeFileSync(path.join(nested, '..', 'package.json'), '{ not json');

            expect(readOwnVersion(nested)).toBe('1.2.3');
        });

        it('should return unknown when there is no package.json of the library', async () => {
            fs.writeFileSync(path.join(tmpDir, 'package.json'), JSON.stringify({name: 'my-app', version: '9.9.9'}));

            expect(readOwnVersion(tmpDir)).toBe('unknown');
        });
    });
});
