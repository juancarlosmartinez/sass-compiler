import {afterEach, beforeEach, describe, it} from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import fsPromises from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import {writeFile} from "../../src/util/fs";

describe('Util fs writeFile', () => {
    let tmpDir: string;

    beforeEach(() => {
        tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sass-compiler-fs'));
    });

    afterEach(() => {
        fs.rmSync(tmpDir, {recursive: true, force: true});
    });

    it('should create the directory and write the file', async () => {
        const file = path.join(tmpDir, 'a', 'b', 'main.css');

        await writeFile(file, '.a{}');

        assert.equal(fs.readFileSync(file, 'utf-8'), '.a{}');
        assert.deepEqual(fs.readdirSync(path.dirname(file)), ['main.css']);
    });

    it('should replace an existing file without removing it first', async (t) => {
        const file = path.join(tmpDir, 'main.css');
        fs.writeFileSync(file, '.old{}');
        const realRename = fsPromises.rename;
        const existedWhenReplaced: boolean[] = [];
        t.mock.method(fsPromises, 'rename', async (from: fs.PathLike, to: fs.PathLike) => {
            existedWhenReplaced.push(fs.existsSync(to));
            return realRename(from, to);
        });

        await writeFile(file, '.new{}');

        // Whoever reads the file sees the old content or the new one, never a missing file
        assert.deepEqual(existedWhenReplaced, [true]);
        assert.equal(fs.readFileSync(file, 'utf-8'), '.new{}');
        assert.deepEqual(fs.readdirSync(tmpDir), ['main.css']);
    });

    it('should remove the temporary file and keep the old one when the write fails', async (t) => {
        const file = path.join(tmpDir, 'main.css');
        fs.writeFileSync(file, '.old{}');
        t.mock.method(fsPromises, 'rename', async () => {
            throw new Error('disk full');
        });

        await assert.rejects(writeFile(file, '.new{}'), {message: 'disk full'});

        assert.equal(fs.readFileSync(file, 'utf-8'), '.old{}');
        assert.deepEqual(fs.readdirSync(tmpDir), ['main.css']);
    });
});
