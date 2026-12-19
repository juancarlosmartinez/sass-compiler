module.exports = {
    entries: [
        {
            baseDir: 'test/fixtures',
            outputDir: 'test/css',
            output: {
                filename: '[name].[hash].css',
                manifest: {
                    path: 'test',
                },
            },
        },
    ],
}
