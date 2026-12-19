import {ChangeEvent} from "./change-event";
import {setInterval} from "node:timers";
import {log} from "../../util/log";

export class ChangeQueue {
    /* STATIC */

    /* INSTANCE */
    private readonly queue: ChangeEvent[] = [];
    private processing: Promise<void> | null = null;
    private interval: NodeJS.Timeout|null = null;
    public constructor() {
        this.start();
    }

    private start(): void {
        this.interval = setInterval(() => {
            if (!this.processing && this.queue.length > 0) {
                const event = this.queue.shift()!;
                log(`Processing event ${event.event}`);
                this.processing = event.process()
                    // The event reports its own errors
                    .catch(() => {})
                    .finally(() => {
                        this.processing = null;
                    })
                ;
            }
        }, 100);
    }

    public push(event: ChangeEvent): void {
        this.queue.push(event);
    }

    /**
     * Stop processing events, discarding the pending ones. Resolves when the event being processed, if any, is done.
     */
    public async stop(): Promise<void> {
        if (this.interval) {
            clearInterval(this.interval);
            this.interval = null;
        }
        this.queue.length = 0;
        await this.processing;
    }
}