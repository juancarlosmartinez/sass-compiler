import {log} from '../../src/util/log';

describe('Util Log tests', () => {
    it('should not log nor throw when the log is not initialized', () => {
        const consoleLog = jest.spyOn(console, 'log').mockImplementation(() => {});

        try {
            expect(() => log('test')).not.toThrow();
            expect(consoleLog).not.toHaveBeenCalled();
        } finally {
            consoleLog.mockRestore();
        }
    });
});
