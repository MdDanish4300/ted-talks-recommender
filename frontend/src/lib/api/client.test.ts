import { afterEach, describe, expect, it, vi } from "vitest";

import {
  ApiError,
  apiRequest,
  getApiErrorMessage,
  getInterestRecommendations,
  getTalks,
} from "@/lib/api/client";
import type { TalkListResponse } from "@/lib/api/types";

function jsonResponse(body: unknown, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    text: async () => JSON.stringify(body),
  } as Response;
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("TEDWise API client", () => {
  it("parses catalog JSON using the backend response contract", async () => {
    const payload: TalkListResponse = {
      items: [{
        id: "example_slug",
        title: "Example talk",
        speaker: "Example speaker",
        description: "A talk summary",
        topics: ["Education"],
        duration: 12,
        year: 2020,
        image: null,
        tedUrl: "https://www.ted.com/talks/example_slug",
      }],
      total: 1,
      page: 1,
      page_size: 12,
      total_pages: 1,
    };
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(payload));
    vi.stubGlobal("fetch", fetchMock);

    await expect(getTalks({ page: 1, page_size: 12 })).resolves.toEqual(payload);
    expect(fetchMock.mock.calls[0]?.[0]).toContain("/talks?page=1&page_size=12");
  });

  it("serializes repeated topics and POST JSON through one client", async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse({ items: [], total: 0 }));
    vi.stubGlobal("fetch", fetchMock);

    await getTalks({ topic: ["Education", "Science"] });
    await apiRequest("/recommendations/interests", {
      method: "POST",
      body: { interests: ["Education"], limit: 5 },
    });

    expect(fetchMock.mock.calls[0]?.[0]).toContain("topic=Education&topic=Science");
    expect(fetchMock.mock.calls[1]?.[1]).toMatchObject({ method: "POST", body: '{"interests":["Education"],"limit":5}' });
  });

  it("posts interest labels and limit to the interest recommendation endpoint", async () => {
    const response = { strategy: "tfidf", items: [], total: 0 };
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(response));
    vi.stubGlobal("fetch", fetchMock);

    await expect(getInterestRecommendations({ interests: ["Artificial Intelligence", "Education"], limit: 10 }))
      .resolves.toEqual(response);
    expect(fetchMock.mock.calls[0]?.[0]).toContain("/recommendations/interests");
    expect(fetchMock.mock.calls[0]?.[1]).toMatchObject({
      method: "POST",
      body: '{"interests":["Artificial Intelligence","Education"],"limit":10}',
    });
  });

  it("converts FastAPI HTTP errors to a consistent ApiError", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(jsonResponse({ detail: "Talk not found" }, 404)));

    await expect(apiRequest("/talks/missing")).rejects.toMatchObject({
      name: "ApiError",
      kind: "http",
      status: 404,
      message: "Talk not found",
    });
  });

  it("handles backend network failure", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("Failed to fetch")));

    await expect(apiRequest("/talks")).rejects.toMatchObject({ kind: "network" });
  });

  it("times out a request that does not settle", async () => {
    vi.useFakeTimers();
    const fetchMock = vi.fn((_url: RequestInfo | URL, init?: RequestInit) => new Promise<Response>((_resolve, reject) => {
      init?.signal?.addEventListener("abort", () => reject(new Error("aborted")), { once: true });
    }));
    vi.stubGlobal("fetch", fetchMock);

    const pending = apiRequest("/talks", { timeoutMs: 5 });
    const timeoutExpectation = expect(pending).rejects.toMatchObject({ kind: "timeout" });
    await vi.advanceTimersByTimeAsync(6);
    await timeoutExpectation;
  });

  it("reports malformed JSON and exposes a safe display message", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, status: 200, text: async () => "<html>" }));
    let caught: unknown;
    try {
      await apiRequest("/talks");
    } catch (error) {
      caught = error;
    }

    expect(caught).toBeInstanceOf(ApiError);
    expect(getApiErrorMessage(caught)).toBe("The backend returned an invalid JSON response");
  });
});
