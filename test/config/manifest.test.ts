import {afterEach, beforeEach, describe, it} from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import fsPromises from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import {Manifest} from "../../src/config/manifest";

describe('Manifest', () => {
    let tmpDir: string;

    const readManifest = (file = 'manifest.json') => JSON.parse(fs.readFileSync(path.join(tmpDir, file), 'utf-8'));
    const leftovers = () => fs.readdirSync(tmpDir).filter(file => file !== 'manifest.json');

    beforeEach(() => {
        tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sass-compiler-manifest'));
    });

    afterEach(() => {
        fs.rmSync(tmpDir, {recursive: true, force: true});
    });

    it('should save the mapping sorted by key', async () => {
        const manifest = Manifest.build({path: tmpDir});
        manifest.add('src/b', 'css/b.css');
        manifest.add('src/a', 'css/a.css');

        await manifest.save();

        assert.equal(
            fs.readFileSync(path.join(tmpDir, 'manifest.json'), 'utf-8'),
            JSON.stringify({'src/a': 'css/a.css', 'src/b': 'css/b.css'}, null, 2),
        );
    });

    it('should create the directory and use the configured file name', async () => {
        const manifest = Manifest.build({path: path.join(tmpDir, 'nested', 'dir'), filename: 'assets.json'});
        manifest.add('src/a', 'css/a.css');

        await manifest.save();

        assert.deepEqual(readManifest('nested/dir/assets.json'), {'src/a': 'css/a.css'});
    });

    it('should not wait for a lock file left by a killed process', {timeout: 2000}, async () => {
        fs.writeFileSync(path.join(tmpDir, 'manifest.json.lock'), '999999');
        const manifest = Manifest.build({path: tmpDir});
        manifest.add('src/a', 'css/a.css');

        await manifest.save();

        assert.deepEqual(readManifest(), {'src/a': 'css/a.css'});
    });

    it('should keep every change when saving concurrently, with fewer writes than saves', async (t) => {
        const rename = t.mock.method(fsPromises, 'rename');
        const manifest = Manifest.build({path: tmpDir});

        await Promise.all(Array.from({length: 50}, async (_, i) => {
            manifest.add(`src/file-${i}`, `css/file-${i}.css`);
            await manifest.save();
        }));

        assert.equal(Object.keys(readManifest()).length, 50);
        // Saves requested while another one is waiting to start join it
        assert.ok(rename.mock.callCount() < 50, `${rename.mock.callCount()} writes for 50 saves`);
        assert.deepEqual(leftovers(), []);
    });

    it('should include the changes made while a save is being written', async (t) => {
        const rename = t.mock.method(fsPromises, 'rename');
        const manifest = Manifest.build({path: tmpDir});
        manifest.add('src/a', 'css/a.css');
        const first = manifest.save();

        // The first save has started writing: this change needs a second write
        await Promise.resolve();
        manifest.add('src/b', 'css/b.css');
        const second = manifest.save();

        await Promise.all([first, second]);
        assert.equal(rename.mock.callCount(), 2);
        assert.deepEqual(readManifest(), {'src/a': 'css/a.css', 'src/b': 'css/b.css'});
    });

    it('should report a failed write, clean up and keep saving afterwards', async (t) => {
        const consoleError = t.mock.method(console, 'error', () => {});
        const rename = t.mock.method(fsPromises, 'rename');
        rename.mock.mockImplementationOnce(async () => {
            throw new Error('disk full');
        });
        const manifest = Manifest.build({path: tmpDir});
        manifest.add('src/a', 'css/a.css');

        assert.equal(await manifest.save(), undefined);
        assert.equal(consoleError.mock.callCount(), 1);
        const [message, error] = consoleError.mock.calls[0].arguments;
        assert.match(message, /Error saving manifest/);
        assert.ok(error instanceof Error);
        assert.deepEqual(fs.readdirSync(tmpDir), []);

        // The next write uses the real rename again
        await manifest.save();
        assert.deepEqual(readManifest(), {'src/a': 'css/a.css'});
    });
});
