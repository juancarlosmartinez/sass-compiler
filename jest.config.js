/** @type {import('ts-jest').JestConfigWithTsJest} **/
module.exports = {
    testEnvironment: "node",
    transform: {
        // The tests need the Jest types, which the build tsconfig does not include
        "^.+.tsx?$": ["ts-jest", {tsconfig: "tsconfig.test.json"}],
    },
    collectCoverage: true,
    collectCoverageFrom: ["src/**/*.ts"],
    coverageThreshold: {
        global: {
            branches: 82,
            functions: 82,
            lines: 85,
            statements: 85,
        }
    },
    coverageDirectory: "coverage",
};