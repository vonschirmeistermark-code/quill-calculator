/// <reference lib="webworker" />
// Runs Giac (compiled to WebAssembly) off the main thread so the keypad
// never freezes while a calculation is running.

// The Emscripten build expects a few browser globals; a worker has none.
const g = self as unknown as Record<string, unknown>;
g.window = self;
g.innerWidth = 1080;
g.alert = (m: unknown) => console.warn(m);
g.prompt = () => null;
g.document = {
  title: "",
  currentScript: null,
  getElementById: () => null,
  createElement: () => ({ style: {}, getContext: () => null, addEventListener() {} }),
  addEventListener() {},
};

type Req = { id: number; code: string };

let caseval: ((s: string) => string) | null = null;
const ready = (async () => {
  const mod = (await import("@basthon/xcas-wasm")).default as any;
  await new Promise<void>((resolve, reject) => {
    mod.onRuntimeInitialized = resolve;
    mod.onAbort = reject;
    mod.run();
  });
  caseval = mod.cwrap("caseval", "string", ["string"]);
})();

self.onmessage = async (e: MessageEvent<Req>) => {
  const { id, code } = e.data;
  try {
    await ready;
    // Giac reports syntax errors on the console, so collect what it prints.
    const logs: string[] = [];
    const keep = { log: console.log, warn: console.warn, error: console.error };
    console.log = console.warn = console.error = (...a: unknown[]) => logs.push(a.join(" "));
    let out: string;
    try {
      out = caseval!(code);
    } finally {
      Object.assign(console, keep);
    }
    self.postMessage({ id, ok: true, out, logs });
  } catch (err) {
    self.postMessage({ id, ok: false, out: String(err) });
  }
};

ready.then(
  () => self.postMessage({ id: -1, ok: true, out: "ready" }),
  (err) => self.postMessage({ id: -1, ok: false, out: String(err) }),
);
