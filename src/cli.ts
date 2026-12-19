#!/usr/bin/env node
import {loader} from "./config/config";
import {Compiler} from "./compile/compile";
import {CompileError} from "./compile/compile-error";
import {Options} from "./options/options";
import {Log} from "./util/log";

const main = async (): Promise<void> => {
    const options = Options.build();

    Log.init(options);

    // Load configuration file
    const config = await loader(options);

    const compiler = Compiler.build(options);

    await compiler.compile(config);
}

main().then(() => {
}).catch((err) => {
    // Expected failures only need their message; anything else is a bug, so keep the stack trace
    console.error(err instanceof CompileError ? `Error: ${err.message}` : err);
    process.exit(1);
});