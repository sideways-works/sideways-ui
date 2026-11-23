// ImageSigner gets the gateway's proxy link for each outside image URL,
// in order; "" for one it won't proxy.
export type ImageSigner = (urls: string[]) => Promise<string[]>;

const signed = new Map<string, Promise<string>>();

// batched asks signer once for every URL asked within the same tick, and
// once ever for each URL.
export function batched(signer: ImageSigner): (url: string) => Promise<string> {
  let queue: { url: string; done: (to: string) => void }[] = [];
  const flush = () => {
    const ask = queue;
    queue = [];
    signer(ask.map((q) => q.url)).then(
      (out) => {
        for (const [i, q] of ask.entries()) q.done(out[i] ?? "");
      },
      () => {
        for (const q of ask) {
          signed.delete(q.url);
          q.done("");
        }
      },
    );
  };
  return (url) => {
    let p = signed.get(url);
    if (!p) {
      p = new Promise((done) => {
        if (!queue.length) queueMicrotask(flush);
        queue.push({ url, done });
      });
      signed.set(url, p);
    }
    return p;
  };
}

// fetchSigner signs through the gateway's API with a fetch that carries
// the viewer's session, such as the host's piperun.fetch.
export function fetchSigner(
  fetch: (path: string, init?: RequestInit) => Promise<Response>,
): ImageSigner {
  return async (urls) => {
    const r = await fetch("/api/v1/image-proxy/sign", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ urls }),
    });
    if (!r.ok) throw new Error(`signing images: ${r.status}`);
    return ((await r.json()) as { urls: string[] }).urls;
  };
}
