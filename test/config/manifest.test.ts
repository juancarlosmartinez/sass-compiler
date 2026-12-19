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
        jest.restoreAllMocks();
        fs.rmSync(tmpDir, {recursive: true, force: true});
    });

    it('should save the mapping sorted by key', async () => {
        const manifest = Manifest.build({path: tmpDir});
        manifest.add('src/b', 'css/b.css');
        manifest.add('src/a', 'css/a.css');

        await manifest.save();

        expect(fs.readFileSync(path.join(tmpDir, 'manifest.json'), 'utf-8'))
            .toBe(JSON.stringify({'src/a': 'css/a.css', 'src/b': 'css/b.css'}, null, 2));
    });

    it('should create the directory and use the configured file name', async () => {
        const manifest = Manifest.build({path: path.join(tmpDir, 'nested', 'dir'), filename: 'assets.json'});
        manifest.add('src/a', 'css/a.css');

        await manifest.save();

        expect(readManifest('nested/dir/assets.json')).toEqual({'src/a': 'css/a.css'});
    });

    it('should not wait for a lock file left by a killed process', async () => {
        fs.writeFileSync(path.join(tmpDir, 'manifest.json.lock'), '999999');
        const manifest = Manifest.build({path: tmpDir});
        manifest.add('src/a', 'css/a.css');

        await manifest.save();

        expect(readManifest()).toEqual({'src/a': 'css/a.css'});
    }, 2000);

    it('should keep every change when saving concurrently, with fewer writes than saves', async () => {
        const rename = jest.spyOn(fsPromises, 'rename');
        const manifest = Manifest.build({path: tmpDir});

        await Promise.all(Array.from({length: 50}, async (_, i) => {
            manifest.add(`src/file-${i}`, `css/file-${i}.css`);
            await manifest.save();
        }));

        expect(Object.keys(readManifest())).toHaveLength(50);
        // Saves requested while another one is waiting to start join it
        expect(rename.mock.calls.length).toBeLessThan(50);
        expect(leftovers()).toEqual([]);
    });

    it('should include the changes made while a save is being written', async () => {
        const rename = jest.spyOn(fsPromises, 'rename');
        const manifest = Manifest.build({path: tmpDir});
        manifest.add('src/a', 'css/a.css');
        const first = manifest.save();

        // The first save has started writing: this change needs a second write
        await Promise.resolve();
        manifest.add('src/b', 'css/b.css');
        const second = manifest.save();

        await Promise.all([first, second]);
        expect(rename).toHaveBeenCalledTimes(2);
        expect(readManifest()).toEqual({'src/a': 'css/a.css', 'src/b': 'css/b.css'});
    });

    it('should report a failed write, clean up and keep saving afterwards', async () => {
        const consoleError = jest.spyOn(console, 'error').mockImplementation(() => {});
        const rename = jest.spyOn(fsPromises, 'rename').mockRejectedValueOnce(new Error('disk full'));
        const manifest = Manifest.build({path: tmpDir});
        manifest.add('src/a', 'css/a.css');

        await expect(manifest.save()).resolves.toBeUndefined();
        expect(consoleError).toHaveBeenCalledWith(expect.stringContaining('Error saving manifest'), expect.any(Error));
        expect(fs.readdirSync(tmpDir)).toEqual([]);

        rename.mockRestore();
        await manifest.save();
        expect(readManifest()).toEqual({'src/a': 'css/a.css'});
    });
});
