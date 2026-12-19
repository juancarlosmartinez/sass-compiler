module.exports = {
    output: {
        filename: '[name].min.css',
        manifest: {
            path: 'test',
            filename: 'assets.json',
        },
    },
    entries: [
        {
            baseDir: 'test/a',
            outputDir: 'test/a-css',
        },
        {
            baseDir: 'test/b',
            outputDir: 'test/ignored',
            outputConfig: {
                directory: 'test/b-css',
                filename: '[name].css',
            },
            output: {
                filename: '[name].ignored.css',
            },
            minify: false,
            sourceMap: true,
        },
    ],
}
