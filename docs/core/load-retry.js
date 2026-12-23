// Asks again for app files the server did not deliver (the live site now and then answers one of them with 503).
// Chrome and Edge fetch only the missing file again. A browser that keeps the failure ends with the reload message.

export const LOAD_RETRY_DELAYS_MS = Object.freeze([500, 1500, 4000]);

// How Chrome/Edge, Firefox and Safari report a module file that did not arrive.
const LOAD_FAILURE = /dynamically imported module|importing a module script failed/i;

const pause = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); });

/** True when a file did not arrive; false for errors in the code itself, which trying again cannot help. */
export function isLoadFailure(error) {
  return error?.name === 'TypeError' && LOAD_FAILURE.test(String(error.message));
}

/** Runs `load` (a function around import()) and repeats it only while a file does not arrive. */
export async function importWithRetry(load, { delays = LOAD_RETRY_DELAYS_MS, wait = pause } = {}) {
  for (let attempt = 0; ; attempt += 1) {
    try {
      return await load();
    } catch (error) {
      if (!isLoadFailure(error)) throw error;
      if (attempt >= delays.length) {
        throw new Error(`A file of this page did not arrive after ${attempt + 1} tries. Reload the page to try again. (${error.message})`, { cause: error });
      }
      console.warn(`File not delivered, trying again (${attempt + 1} of ${delays.length})`, error);
      await wait(delays[attempt]);
    }
  }
}
