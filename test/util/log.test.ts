import {describe, it} from "node:test";
import assert from "node:assert/strict";
import {log} from '../../src/util/log';

describe('Util Log tests', () => {
    it('should not log nor throw when the log is not initialized', (t) => {
        const consoleLog = t.mock.method(console, 'log', () => {});

        assert.doesNotThrow(() => log('test'));
        assert.equal(consoleLog.mock.callCount(), 0);
    });
});
