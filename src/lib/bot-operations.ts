const MAX_ATTEMPTS = 3;
const BASE_DELAY_MS = 500;
const MAX_DELAY_MS = 5_000;

export function createSerialQueue() {
  let tail: Promise<void> = Promise.resolve();
  return function enqueue<T>(operation: () => Promise<T>) {
    const result = tail.then(operation, operation);
    tail = result.then(() => undefined, () => undefined);
    return result;
  };
}

function delay(milliseconds: number) {
  return new Promise<void>((resolve) => setTimeout(resolve, milliseconds));
}

export async function startBotServices(
  startRoster: () => void,
  register: () => Promise<Response>,
  wait?: (milliseconds: number) => Promise<void>,
) {
  startRoster();
  try {
    return (await retryTransientRequest(register, wait)).ok;
  } catch {
    return false;
  }
}

function retryDelay(response: Response, attempt: number) {
  const retryAfter = Number(response.headers.get('retry-after'));
  if (Number.isFinite(retryAfter) && retryAfter > 0) {
    return Math.min(MAX_DELAY_MS, retryAfter * 1000);
  }
  return Math.min(MAX_DELAY_MS, BASE_DELAY_MS * 2 ** (attempt - 1));
}

export async function retryTransientRequest(
  request: () => Promise<Response>,
  wait: (milliseconds: number) => Promise<void> = delay,
) {
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt += 1) {
    let response: Response;
    try {
      response = await request();
    } catch (error) {
      if (attempt === MAX_ATTEMPTS) throw error;
      await wait(Math.min(MAX_DELAY_MS, BASE_DELAY_MS * 2 ** (attempt - 1)));
      continue;
    }

    if (response.status !== 429 && response.status < 500) return response;
    if (attempt === MAX_ATTEMPTS) return response;
    await wait(retryDelay(response, attempt));
  }

  throw new Error('Request retry loop exited unexpectedly.');
}
