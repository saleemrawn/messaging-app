import { isAxiosError } from "axios";

// The hosted API sleeps when idle and takes about a minute to wake up. Until
// then the host may answer with a 502-504, which the browser reports as a
// network error, because the host's own responses have no CORS headers.
const RETRY_DELAY_MS = 5_000;
const MAX_RETRIES = 18;
const NETWORK_ERROR_CODE = "ERR_NETWORK";
const WAKING_STATUSES: readonly number[] = [502, 503, 504];

function isWakingError(error: unknown): boolean {
  // Offline, the request never left the device, so waiting won't help.
  if (!isAxiosError(error) || !navigator.onLine) return false;
  return error.response
    ? WAKING_STATUSES.includes(error.response.status)
    : error.code === NETWORK_ERROR_CODE;
}

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

// Repeats a request until the API is awake, for about 90 seconds. Only for
// reads: a repeated POST could send a message twice.
async function retryWhileWaking<T>(
  request: () => Promise<T>,
  retriesLeft = MAX_RETRIES,
): Promise<T> {
  try {
    return await request();
  } catch (error: unknown) {
    if (retriesLeft === 0 || !isWakingError(error)) throw error;
  }
  await wait(RETRY_DELAY_MS);
  return retryWhileWaking(request, retriesLeft - 1);
}

export { MAX_RETRIES, RETRY_DELAY_MS, retryWhileWaking };
