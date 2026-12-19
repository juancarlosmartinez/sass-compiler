[npm-image]: https://img.shields.io/npm/v/node-sass-compiler.svg
[npm-url]: https://npmjs.com/package/node-sass-compiler
[downloads-image]: https://img.shields.io/npm/dm/node-sass-compiler.svg
[downloads-url]: https://npmjs.com/package/node-sass-compiler
[node-version-image]: https://img.shields.io/node/v/node-sass-compiler.svg
[node-version-url]: https://nodejs.org/en/download
[license-image]: https://img.shields.io/npm/l/node-sass-compiler.svg?maxAge=2592000
[license-url]: https://github.com/juancarlosmartinez/sass-compiler/blob/master/LICENSE

# sass-compiler

[![NPM Version][npm-image]][npm-url]
[![NPM Downloads][downloads-image]][downloads-url]
[![Node.js Version][node-version-image]][node-version-url]
[![License][license-image]][license-url]

> A compiler for scss and sass files to css

## Installation
Install the package using npm or yarn as a dev dependency.

### NPM
```bash
npm install --save-dev node-sass-compiler
```

### Yarn
```bash
yarn add --dev node-sass-compiler
```

## Basic usage

```bash
sass-compiler
```
This command will compile all the scss and sass files in the `.` directory and will output the css files in the same directory.

For customize the input and output directories you must create a `sass-compiler.config.js` file in the root of your project.

```javascript
module.exports = {
    entries: [
        {
            baseDir: './src/app/scss',
            outputConfig: {
                directory: './src/app/css',
            },
        }
    ]
}
```

It replicates the directory structure of the `baseDir` directory in the output directory.

The configuration file can be a CommonJS or an ES module: `sass-compiler.config.mjs` and `sass-compiler.config.cjs` are also looked up, in that order after `sass-compiler.config.js`, and a `sass-compiler.config.js` in a project with `"type": "module"` is loaded as an ES module.

```javascript
// sass-compiler.config.mjs
export default {
    entries: [
        {
            baseDir: './src/app/scss',
            outputConfig: {
                directory: './src/app/css',
            },
        }
    ]
}
```

You can create multiple entries to compile multiple directories.

## Advanced usage
There are some options you can use to customize the compilation process.

```javascript
module.exports = {
    entries: [
        {
            baseDir: './src/app/scss',
            outputConfig: {
                directory: './public/css',
                filename: '[name].[hash].css',
                manifest: {
                    path: './public',
                    filename: 'manifest.json',
                },
            },
            filenames: /^[^_.].*\.(scss|sass)$/,
            minify: true,
            sourceMap: false,
        }
    ]
}
```

- `entries`: An array of objects, one per directory to compile. Every property is optional.
  - `baseDir`: The directory containing the scss/sass files. Default is `.`.
  - `outputConfig`: The output options.
    - `directory`: The directory where the compiled css files will be saved. The directory structure of `baseDir` is replicated in it. Default is the same directory as `baseDir`.
    - `filename`: The name of the compiled css file. Default is `[name].css`. You can use these placeholders:
      - `[name]`: The name of the scss/sass file without the extension.
      - `[hash]`: An 8-character hash of the compiled css content.
    - `manifest`: An optional object to generate a JSON manifest that maps each source file (without extension) to its compiled css file.
      - `path`: The directory where the manifest file is saved. Required.
      - `filename`: The name of the manifest file. Default is `manifest.json`.
  - `filenames`: A regex to match the names of the scss/sass files to compile. Default is `/^[^_.].*\.(scss|sass)$/`, which compiles every scss/sass file except partials (files starting with `_`) and hidden files, as Sass does.
  - `minify`: Whether to minify the compiled css. Default is `true`, or `false` with `--watch`.
  - `sourceMap`: Whether to generate a source map (`<file>.css.map`) for each compiled css file, linked from a `sourceMappingURL` comment. Default is `false`.

### Validation
The configuration is checked before compiling, so that a mistake does not go unnoticed:
- A value of the wrong type, like a string in `filenames` or in `outputConfig`, or a `manifest` without `path`, is an error: nothing is compiled.
- An unknown key, like a misspelled `basedir`, is ignored with a warning that suggests the right key. `minify` and `sourceMap` with a value that is not a boolean are taken as `true` or `false`, also with a warning.

```
Warning: Unknown key entries[0].basedir is ignored: did you mean entries[0].baseDir?
```

### Alternative format
The following format is also accepted. Inside an entry, `outputConfig` takes precedence over `outputDir` and `output`.

```javascript
module.exports = {
    // Optional: default output options for every entry that does not set its own
    output: {
        filename: '[name].[hash].css',
        manifest: {
            path: './public',
        },
    },
    entries: [
        {
            baseDir: './src/app/scss',
            outputDir: './public/css',       // same as outputConfig.directory
            output: {                        // same as outputConfig.filename / outputConfig.manifest
                filename: '[name].css',
            },
        }
    ]
}
```

Entries that point to the same manifest file share it, so a single manifest can list the files of every entry.


## Development
If you don't want to run the command every time you make a change in the scss files, you can use the `--watch` flag.

```bash
sass-compiler --watch
```

## Options
- `--watch`: Watch the files for changes and recompile them on the fly.
- `--config <path>`: Specify the path to the configuration file (`--config path` or `--config=path`). By default, it will look for a `sass-compiler.config.js`, `sass-compiler.config.mjs` or `sass-compiler.config.cjs` file in the root of your project.
- `--verbose`: Show more information about the compilation process.
- `--version` or `-v`: Show the version of the package.
- `--help` or `-h`: Show the help message.

`--watch` and `--verbose` can be turned off with `--no-watch` and `--no-verbose`. An unknown option, an argument without an option or an option without its value is an error, so that a typo does not go unnoticed.

The command exits with code `1` if the arguments are not valid, a file fails to compile or an entry is invalid (except in `--watch` mode, which reports the errors and keeps watching).

## Programmatic usage
The package can also be used from your own scripts. `compile` takes the same configuration as `sass-compiler.config.js` and resolves once the files are compiled. TypeScript types are included.

```javascript
const {compile, CompileError} = require('node-sass-compiler');

compile({
    entries: [
        {
            baseDir: './src/app/scss',
            outputConfig: {
                directory: './src/app/css',
            },
        }
    ]
}).catch(err => {
    // A CompileError means that a file failed to compile (the details have been printed) or the configuration is invalid
    console.error(err.message);
    process.exitCode = 1;
});
```

The second argument accepts the `watch` and `verbose` options. In watch mode, `compile` resolves once the initial compilation has finished and returns an object to stop watching:

```javascript
const compiler = await compile(config, {watch: true});

// Later
await compiler.stop();
```

## Author
Juan Carlos Martínez - [juancarlosmartinez](https://github.com/juancarlosmartinez)
