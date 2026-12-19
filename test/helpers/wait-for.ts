/**
 * Wait until a condition holds, checking it every `interval` ms. Fails with `message` after `timeout` ms.
 * Used to wait for the watcher to process a change without depending on how long it takes.
 */
export const waitFor = async (
    condition: () => boolean | Promise<boolean>,
    message: string,
    {timeout = 5000, interval = 50}: {timeout?: number, interval?: number} = {},
): Promise<void> => {
    const deadline = Date.now() + timeout;
    while (!await condition()) {
        if (Date.now() > deadline) {
            throw new Error(`Timed out after ${timeout} ms waiting until ${message}`);
        }
        await new Promise(resolve => setTimeout(resolve, interval));
    }
};
