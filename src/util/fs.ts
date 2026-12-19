
import fs from "node:fs/promises";
import path from "node:path";

const exists = async (file: string): Promise<boolean> => {
    return fs.access(file).then(() => true).catch(() => false);
}

/**
 * Write a file, creating its directory. The data is written to a temporary file that then replaces the target, so
 * that whoever reads it (a dev server, a live reload) never finds it missing or half written.
 */
const writeFile = async (file: string, data: string) => {
    await fs.mkdir(path.dirname(file), {
        recursive: true
    });

    const tmpFile = `${file}.${process.pid}.tmp`;
    try {
        await fs.writeFile(tmpFile, data);
        await fs.rename(tmpFile, file);
    } catch (err) {
        await fs.rm(tmpFile, {force: true});
        throw err;
    }
}

const isDir = async (path: string): Promise<boolean> => {
    const stats = await fs.stat(path);
    return stats.isDirectory();
}

export {
    exists,
    writeFile,
    isDir
};