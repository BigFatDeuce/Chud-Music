import { parentPort, workerData } from 'node:worker_threads';
import { readFile } from 'node:fs/promises';
import { buildEngine } from './adblock-rules';

// Builds the ad-blocking engine off the main thread: parsing ~6 MB of filter lists allocates a
// lot of short-lived memory. The main process only receives the compact serialized engine, and
// this thread's memory goes back to the system when it exits.

export interface BuildRequest {
  lists: string[];
  resources: string | null;
}
export interface Built {
  engine: Uint8Array;
  /** How many rules it holds: counted here, that reads every one of them again. */
  filters: number;
  /** Rules left out because they would have stopped the player itself. */
  dropped: string[];
}

async function run(): Promise<void> {
  const req = workerData as BuildRequest;
  const texts = await Promise.all(req.lists.map((f) => readFile(f, 'utf8')));
  const { engine, filters, dropped } = buildEngine(texts, req.resources ? await readFile(req.resources, 'utf8') : undefined);
  const out: Built = { engine: engine.serialize(), filters, dropped };
  parentPort!.postMessage(out, [out.engine.buffer as ArrayBuffer]);
}

void run();
