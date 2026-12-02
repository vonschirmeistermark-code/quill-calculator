// Thin promise wrapper around the Giac worker.
export type GiacReply = { out: string; logs: string[] };
type Pending = { resolve: (r: GiacReply) => void; reject: (e: Error) => void };

let worker: Worker | null = null;
let nextId = 1;
const pending = new Map<number, Pending>();
let readyResolve: () => void;
let readyReject: (e: Error) => void;
const readyPromise = new Promise<void>((res, rej) => {
  readyResolve = res;
  readyReject = rej;
});

function start() {
  if (worker) return worker;
  worker = new Worker(new URL("./giac.worker.ts", import.meta.url), { type: "module" });
  worker.onmessage = (e: MessageEvent<{ id: number; ok: boolean; out: string; logs?: string[] }>) => {
    const { id, ok, out, logs = [] } = e.data;
    if (id === -1) return ok ? readyResolve() : readyReject(new Error(out));
    const p = pending.get(id);
    if (!p) return;
    pending.delete(id);
    ok ? p.resolve({ out, logs }) : p.reject(new Error(out));
  };
  return worker;
}

/** Send raw Giac code and get Giac's raw text answer. Calls run in order. */
export function giacCall(code: string): Promise<GiacReply> {
  const w = start();
  const id = nextId++;
  return new Promise((resolve, reject) => {
    pending.set(id, { resolve, reject });
    w.postMessage({ id, code });
  });
}

/** Starts the engine (if needed) and resolves once Giac has loaded. */
export function engineReady(): Promise<void> {
  start();
  return readyPromise;
}

/** Send Giac code and get just its answer text. */
export async function giacRaw(code: string): Promise<string> {
  return (await giacCall(code)).out;
}
