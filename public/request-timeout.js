const REQUEST_TIMEOUT_MS = 15_000;

/** Older browsers lack AbortSignal.timeout; they simply wait for the network as before. */
export function requestTimeout() {
  return AbortSignal.timeout?.(REQUEST_TIMEOUT_MS);
}
