export {};

// Imported first by every engine worker: before an engine loads, every API
// that reaches the network throws, so an include, a data URL or a font a
// diagram names fails rather than loads.
const scope = globalThis as unknown as Record<string, unknown>;
const closed = () => {
  throw new TypeError("the engine worker has no network");
};
scope.fetch = () => Promise.reject(new TypeError("the engine worker has no network"));
for (const api of ["XMLHttpRequest", "WebSocket", "EventSource", "WebTransport", "importScripts"]) {
  scope[api] = closed;
}
