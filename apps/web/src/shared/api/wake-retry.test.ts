import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { AxiosError, type AxiosResponse } from "axios";
import { http, HttpResponse } from "msw";
import { API_URL, server } from "../../test/server.ts";
import { api } from "./client.ts";
import { MAX_RETRIES, RETRY_DELAY_MS, retryWhileWaking } from "./wake-retry.ts";

function networkError() {
  return new AxiosError("Network Error", "ERR_NETWORK");
}

function statusError(status: number) {
  return new AxiosError("Failed", "ERR_BAD_RESPONSE", undefined, undefined, {
    status,
  } as AxiosResponse);
}

// Fails with the given errors in turn, then succeeds.
function createRequest(errors: Error[]) {
  const request = vi.fn<() => Promise<string>>().mockResolvedValue("ok");
  errors.forEach((error) => request.mockRejectedValueOnce(error));
  return request;
}

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("retryWhileWaking", () => {
  test.each([
    ["a network error", networkError],
    ["a 502", () => statusError(502)],
    ["a 503", () => statusError(503)],
    ["a 504", () => statusError(504)],
  ])("retries after %s", async (_, createError) => {
    const request = createRequest([createError(), createError()]);

    const response = retryWhileWaking(request);
    await vi.advanceTimersByTimeAsync(2 * RETRY_DELAY_MS);

    expect(await response).toBe("ok");
    expect(request).toHaveBeenCalledTimes(3);
  });

  test.each([401, 404, 429, 500])(
    "does not retry a %i from the API itself",
    async (status) => {
      const request = createRequest([statusError(status)]);

      await expect(retryWhileWaking(request)).rejects.toThrow("Failed");
      expect(request).toHaveBeenCalledTimes(1);
    },
  );

  test("does not retry an error that isn't from a request", async () => {
    const request = createRequest([new TypeError("Bug")]);

    await expect(retryWhileWaking(request)).rejects.toThrow("Bug");
    expect(request).toHaveBeenCalledTimes(1);
  });

  test("fails straight away when the device is offline", async () => {
    vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
    const request = createRequest([networkError()]);

    await expect(retryWhileWaking(request)).rejects.toThrow("Network Error");
    expect(request).toHaveBeenCalledTimes(1);
  });

  test("gives up after the last retry", async () => {
    const request = createRequest(
      Array.from({ length: MAX_RETRIES + 1 }, networkError),
    );

    const result = expect(retryWhileWaking(request)).rejects.toThrow(
      "Network Error",
    );
    await vi.advanceTimersByTimeAsync(MAX_RETRIES * RETRY_DELAY_MS);

    await result;
    expect(request).toHaveBeenCalledTimes(MAX_RETRIES + 1);
  });
});

describe("api client", () => {
  test("does not retry a POST, which could send a message twice", async () => {
    vi.useRealTimers();
    const onRequest = vi.fn();
    server.use(
      http.post(`${API_URL}/messages`, () => {
        onRequest();
        return HttpResponse.error();
      }),
    );

    await expect(api.post("/messages")).rejects.toThrow();
    expect(onRequest).toHaveBeenCalledTimes(1);
  });

  test("retries a GET until the API is awake", async () => {
    // The mock server needs its own timers, so only the wait is faked.
    vi.useRealTimers();
    vi.useFakeTimers({ toFake: ["setTimeout"], shouldAdvanceTime: false });
    let requestCount = 0;
    server.use(
      http.get(`${API_URL}/auth/me`, () => {
        requestCount += 1;
        return requestCount === 1
          ? new HttpResponse(null, { status: 503 })
          : HttpResponse.json({ success: true });
      }),
    );

    const response = api.get("/auth/me");
    await vi.waitFor(async () => {
      await vi.advanceTimersByTimeAsync(RETRY_DELAY_MS);
      expect(requestCount).toBe(2);
    });

    expect((await response).data).toEqual({ success: true });
  });
});
