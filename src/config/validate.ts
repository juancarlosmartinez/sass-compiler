/**
 * Validation of the configuration as written by the user, so that a typo or a value of the wrong type does not go
 * unnoticed: an unknown key is reported as a warning (it is ignored, as it always was), and a value of the wrong type,
 * which would fail later with a confusing error or be silently ignored, as an error.
 */

type Rule =
    | {type: 'string' | 'boolean' | 'regexp'}
    | {type: 'object', keys: Record<string, Rule>, required?: string[]}
    | {type: 'array', items: Rule};

const STRING: Rule = {type: 'string'};
const BOOLEAN: Rule = {type: 'boolean'};

const MANIFEST: Rule = {
    type: 'object',
    keys: {path: STRING, filename: STRING},
    required: ['path'],
};

const OUTPUT: Rule = {
    type: 'object',
    keys: {filename: STRING, manifest: MANIFEST},
};

const ENTRY: Rule = {
    type: 'object',
    keys: {
        baseDir: STRING,
        outputConfig: {type: 'object', keys: {directory: STRING, filename: STRING, manifest: MANIFEST}},
        outputDir: STRING,
        output: OUTPUT,
        filenames: {type: 'regexp'},
        minify: BOOLEAN,
        sourceMap: BOOLEAN,
    },
};

const CONFIG: Rule = {
    type: 'object',
    keys: {
        entries: {type: 'array', items: ENTRY},
        output: OUTPUT,
    },
};

export interface ValidationResult {
    errors: string[];
    warnings: string[];
}

const isObject = (value: unknown): value is Record<string, unknown> =>
    typeof value === 'object' && value !== null && !Array.isArray(value) && !isRegExp(value);

const isRegExp = (value: unknown): value is RegExp => Object.prototype.toString.call(value) === '[object RegExp]';

/**
 * Describe the type of a value for an error message.
 */
const describe = (value: unknown): string => {
    if (value === null) {
        return 'null';
    }
    if (Array.isArray(value)) {
        return 'an array';
    }
    if (isRegExp(value)) {
        return 'a regular expression';
    }
    if (typeof value === 'function') {
        return 'a function';
    }
    if (typeof value === 'object') {
        return 'an object';
    }
    return `a ${typeof value} (${JSON.stringify(value)})`;
};

const EXPECTED: Record<Rule['type'], string> = {
    string: 'a string',
    boolean: 'a boolean',
    regexp: 'a regular expression',
    object: 'an object',
    array: 'an array',
};

/**
 * The number of single-character edits that turn a string into another one.
 */
const distance = (a: string, b: string): number => {
    let previous = Array.from({length: b.length + 1}, (_, j) => j);
    for (let i = 1; i <= a.length; i++) {
        const current = [i];
        for (let j = 1; j <= b.length; j++) {
            current[j] = Math.min(previous[j] + 1, current[j - 1] + 1, previous[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
        }
        previous = current;
    }
    return previous[b.length];
};

/**
 * The known key a misspelled one was most likely meant to be, if any is close enough.
 */
const suggest = (key: string, known: string[]): string | undefined => {
    const lowerKey = key.toLowerCase();
    let best: string | undefined;
    let bestDistance = Infinity;
    for (const candidate of known) {
        const d = distance(lowerKey, candidate.toLowerCase());
        if (d < bestDistance) {
            best = candidate;
            bestDistance = d;
        }
    }
    return bestDistance <= Math.max(2, Math.floor(key.length / 3)) ? best : undefined;
};

const join = (path: string, key: string): string => path ? `${path}.${key}` : key;

const check = (value: unknown, rule: Rule, path: string, result: ValidationResult): void => {
    // A missing value takes the default one
    if (value === undefined || value === null) {
        return;
    }

    switch (rule.type) {
        case 'string':
            if (typeof value !== 'string') {
                result.errors.push(`${path} must be a string, got ${describe(value)}`);
            }
            return;
        case 'boolean':
            // Any value used to be accepted as true or false: keep accepting it, but report it
            if (typeof value !== 'boolean') {
                result.warnings.push(`${path} should be a boolean, got ${describe(value)}: it is taken as ${Boolean(value)}`);
            }
            return;
        case 'regexp':
            if (!isRegExp(value)) {
                result.errors.push(`${path} must be a regular expression, got ${describe(value)}`);
            }
            return;
        case 'array':
            if (!Array.isArray(value)) {
                result.errors.push(`${path} must be an array, got ${describe(value)}`);
                return;
            }
            value.forEach((item, index) => {
                const itemPath = `${path}[${index}]`;
                if (!isObject(item)) {
                    result.errors.push(`${itemPath} must be ${EXPECTED[rule.items.type]}, got ${describe(item)}`);
                    return;
                }
                check(item, rule.items, itemPath, result);
            });
            return;
        case 'object': {
            if (!isObject(value)) {
                result.errors.push(`${path} must be an object, got ${describe(value)}`);
                return;
            }
            const known = Object.keys(rule.keys);
            for (const [key, child] of Object.entries(value)) {
                const childRule = rule.keys[key];
                if (childRule) {
                    check(child, childRule, join(path, key), result);
                    continue;
                }
                const suggestion = suggest(key, known);
                result.warnings.push(`Unknown key ${join(path, key)} is ignored: `
                    + (suggestion ? `did you mean ${join(path, suggestion)}?` : `expected one of ${known.join(', ')}`));
            }
            for (const key of rule.required ?? []) {
                if (value[key] === undefined || value[key] === null) {
                    result.errors.push(`${join(path, key)} is required`);
                }
            }
            return;
        }
    }
};

/**
 * Validate a configuration as written by the user.
 * @param config The configuration, in any of the accepted formats
 * @returns The errors, for values that cannot be used, and the warnings, for values that are ignored or converted
 */
export const validateConfig = (config: unknown): ValidationResult => {
    const result: ValidationResult = {errors: [], warnings: []};

    if (!isObject(config)) {
        result.errors.push(`The configuration must be an object, got ${config === undefined ? 'nothing' : describe(config)}`);
        return result;
    }

    check(config, CONFIG, '', result);
    return result;
};
