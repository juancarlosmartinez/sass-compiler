/**
 * An expected compilation failure (invalid configuration, Sass errors...). The CLI prints only its message,
 * since the details have already been reported or a stack trace would not help the user.
 */
export class CompileError extends Error {
    public constructor(message: string) {
        super(message);
        this.name = 'CompileError';
    }
}
