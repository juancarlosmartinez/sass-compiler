import {afterEach, beforeEach, describe, it} from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import path from 'node:path';
import os from 'node:os';
import fs from 'node:fs';
import {copyFile, access, mkdtemp, rm} from "node:fs/promises";
import {ChildProcess, ChildProcessWithoutNullStreams, spawn, spawnSync} from "node:child_process";
import {waitFor} from '../helpers/wait-for';

// The tests run from the repository root (the compiled tests live in build/, so __dirname cannot be used)
const testDir = path.resolve('test', 'bin');

let tmpDir: string;
let executable: string;

beforeEach(async () => {
    tmpDir = await mkdtemp(path.join(os.tmpdir(), 'sass-compiler'));
    executable = path.join(tmpDir, 'cli.js');
    await Promise.all([
        build({
            entryPoints: [path.resolve('src', 'cli.ts')],
            platform: 'node',
            bundle: true,
            outfile: executable,
        }),
        copyFile(path.join(testDir, 'sass-compiler.config.js'), path.join(tmpDir, 'sass-compiler.config.js')),
        copyFile(path.join(testDir, 'test.scss'), path.join(tmpDir, 'test.scss')),
        copyFile(path.resolve('package.json'), path.join(tmpDir, 'package.json')),
    ])
})

describe("Compile", () => {
    it("should compile", async () => {
        const code = await run();
        assert.equal(code, 0);

        const existsCSSFile = await access(path.join(tmpDir, 'test.css'), fs.constants.F_OK).then(() => true).catch(() => false);
        assert.equal(existsCSSFile, true);
    });

    it("should run as an executable thanks to the shebang", async () => {
        // npm installs the bin as an executable file that is run directly, not through `node`
        fs.chmodSync(executable, 0o755);

        const result = spawnSync(executable, [], {cwd: tmpDir});

        assert.equal(result.error, undefined);
        assert.equal(result.status, 0);
        assert.equal(fs.existsSync(path.join(tmpDir, 'test.css')), true);
    });

    it("should show the help and the version without compiling", () => {
        const help = spawnSync('node', [executable, '--help'], {cwd: tmpDir, encoding: 'utf-8'});
        assert.equal(help.status, 0);
        assert.match(help.stdout, /^Usage: sass-compiler \[options\]/);
        assert.match(help.stdout, /--config <path>/);

        const version = spawnSync('node', [executable, '-v'], {cwd: tmpDir, encoding: 'utf-8'});
        assert.equal(version.status, 0);
        assert.equal(version.stdout.trim(), JSON.parse(fs.readFileSync('package.json', 'utf-8')).version);

        assert.equal(fs.existsSync(path.join(tmpDir, 'test.css')), false);
    });

    it("should exit with code 1 on an unknown option, without compiling", () => {
        const result = spawnSync('node', [executable, '--wacth'], {cwd: tmpDir, encoding: 'utf-8'});

        assert.equal(result.status, 1);
        assert.match(result.stderr, /^Error: Unknown option '--wacth'/);
        assert.equal(fs.existsSync(path.join(tmpDir, 'test.css')), false);
    });

    it("should warn about an unknown key in the configuration and compile anyway", () => {
        fs.writeFileSync(path.join(tmpDir, 'sass-compiler.config.js'),
            "module.exports = {entries: [{baseDir: '.', outputConfig: {directory: '.'}, sourcemap: true}]};");

        const result = spawnSync('node', [executable], {cwd: tmpDir, encoding: 'utf-8'});

        assert.equal(result.status, 0);
        assert.match(result.stderr, /^Warning: Unknown key entries\[0\]\.sourcemap is ignored: did you mean entries\[0\]\.sourceMap\?$/m);
        assert.equal(fs.existsSync(path.join(tmpDir, 'test.css')), true);
    });

    it("should exit with code 1 on an invalid configuration, without compiling", () => {
        fs.writeFileSync(path.join(tmpDir, 'sass-compiler.config.js'),
            "module.exports = {entries: [{baseDir: '.', outputConfig: '.'}]};");

        const result = spawnSync('node', [executable], {cwd: tmpDir, encoding: 'utf-8'});

        assert.equal(result.status, 1);
        assert.equal(result.stderr,
            'Error: Invalid configuration:\n  - entries[0].outputConfig must be an object, got a string (".")\n');
        assert.equal(fs.existsSync(path.join(tmpDir, 'test.css')), false);
    });

    it("should exit with code 1 when a file fails to compile", async () => {
        fs.writeFileSync(path.join(tmpDir, 'broken.scss'), 'body { color: red');

        const code = await run();
        assert.equal(code, 1);

        // The valid files are compiled anyway
        assert.equal(fs.existsSync(path.join(tmpDir, 'test.css')), true);
        assert.equal(fs.existsSync(path.join(tmpDir, 'broken.css')), false);
    });

    it("should compile without a package.json in the working directory", async () => {
        fs.unlinkSync(path.join(tmpDir, 'package.json'));

        const code = await run();
        assert.equal(code, 0);
        assert.equal(fs.existsSync(path.join(tmpDir, 'test.css')), true);
    });

    it("should delete css file - watch", async () => {
        const child = await run({
            watch: true
        }) as ChildProcess;

        // Stop the CLI even if an assertion fails, or the test run never ends
        try {
            const cssPath = path.join(tmpDir, 'test.css');
            const scssPath = path.join(tmpDir, 'test.scss');

            // The CLI compiles once the watcher is ready: from then on it sees every change
            await waitFor(() => fs.existsSync(cssPath), 'the CLI compiles the file');

            fs.unlinkSync(scssPath);
            await waitFor(() => !fs.existsSync(cssPath), 'the css is deleted');
        } finally {
            child.kill();
        }
    });

    it("should delete css file - initial", async () => {
        const code = await run();
        assert.equal(code, 0);

        const existsCSSFile = await access(path.join(tmpDir, 'test.css'), fs.constants.F_OK).then(() => true).catch(() => false);
        assert.equal(existsCSSFile, true);

        fs.unlinkSync(path.join(tmpDir, 'test.scss'));

        const code2 = await run();
        assert.equal(code2, 0);

        const existsCSSFile2 = await access(path.join(tmpDir, 'test.css'), fs.constants.F_OK).then(() => true).catch(() => false);
        assert.equal(existsCSSFile2, false);
    });
});

const run = ({watch}: {watch?: boolean} = {}): Promise<ChildProcessWithoutNullStreams|number> => {

    const nodeArgs = [executable];

    if (watch) {
        nodeArgs.push('--watch');
    }

    const child = spawn("node", nodeArgs, {
        cwd: tmpDir
    });

    return new Promise(resolve  => {

        child.stdout.on('data', (data) => {
            console.log(data.toString());
        });
        child.stdout.on('error', (data) => {
            console.log(data.toString());
        });

        if (watch) {
            resolve(child);
        } else {
            child.on('exit', (code) => {
                resolve(code!);
            });
        }
    });
}


// Each test builds its own directory
afterEach(async () => {
    await rm(tmpDir, {
        force: true,
        recursive: true
    });
});