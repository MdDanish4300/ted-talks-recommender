import { API_BASE_URL, DEFAULT_API_TIMEOUT_MS, HEALTH_URL } from "@/lib/api/config";
import type {
  CatalogFacetsResponse,
  HealthResponse,
  InterestRecommendationRequest,
  RecommendationResponse,
  TalkListParams,
  TalkListResponse,
  TalkSummary,
} from "@/lib/api/types";

export type ApiErrorKind = "http" | "network" | "timeout" | "invalid-response";

export class ApiError extends Error {
  readonly kind: ApiErrorKind;
  readonly status: number | undefined;

  constructor(message: string, kind: ApiErrorKind, status?: number) {
    super(message);
    this.name = "ApiError";
    this.kind = kind;
    this.status = status;
  }
}

export interface ApiRequestOptions {
  method?: "GET" | "POST";
  body?: unknown;
  signal?: AbortSignal | undefined;
  timeoutMs?: number;
  baseUrl?: string;
}

function makeUrl(baseUrl: string, path: string): string {
  const normalizedBase = baseUrl.replace(/\/+$/, "");
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  return `${normalizedBase}${normalizedPath}`;
}

function errorDetail(body: unknown, status: number): string {
  if (body && typeof body === "object" && "detail" in body) {
    const detail = (body as { detail?: unknown }).detail;
    if (typeof detail === "string" && detail.trim()) return detail;
  }
  return `Request failed with status ${status}`;
}

/** Shared JSON transport with bounded wait time and normalized errors. */
export async function apiRequest<T>(path: string, options: ApiRequestOptions = {}): Promise<T> {
  const {
    method = "GET",
    body,
    signal: parentSignal,
    timeoutMs = DEFAULT_API_TIMEOUT_MS,
    baseUrl = API_BASE_URL,
  } = options;
  const controller = new AbortController();
  let timedOut = false;
  const timeoutId = globalThis.setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);
  const relayAbort = () => controller.abort(parentSignal?.reason);

  if (parentSignal?.aborted) relayAbort();
  else parentSignal?.addEventListener("abort", relayAbort, { once: true });

  const headers = new Headers({ Accept: "application/json" });
  if (body !== undefined) headers.set("Content-Type", "application/json");

  try {
    const requestInit: RequestInit = {
      method,
      headers,
      signal: controller.signal,
    };
    if (body !== undefined) requestInit.body = JSON.stringify(body);
    const response = await fetch(makeUrl(baseUrl, path), requestInit);
    const text = await response.text();
    let parsed: unknown;
    if (text) {
      try {
        parsed = JSON.parse(text);
      } catch {
        throw new ApiError("The backend returned an invalid JSON response", "invalid-response", response.status);
      }
    }
    if (!response.ok) {
      throw new ApiError(errorDetail(parsed, response.status), "http", response.status);
    }
    return parsed as T;
  } catch (error) {
    if (error instanceof ApiError) throw error;
    if (parentSignal?.aborted) throw error;
    if (timedOut) throw new ApiError("The backend request timed out", "timeout");
    throw new ApiError("Could not reach the TEDWise backend", "network");
  } finally {
    globalThis.clearTimeout(timeoutId);
    parentSignal?.removeEventListener("abort", relayAbort);
  }
}

function serializeTalkParams(params: TalkListParams): string {
  const search = new URLSearchParams();
  if (params.q) search.set("q", params.q);
  if (params.speaker) search.set("speaker", params.speaker);
  if (params.sort) search.set("sort", params.sort);
  if (params.page !== undefined) search.set("page", String(params.page));
  if (params.page_size !== undefined) search.set("page_size", String(params.page_size));
  for (const topic of params.topic ?? []) search.append("topic", topic);
  const query = search.toString();
  return query ? `?${query}` : "";
}

export function getTalks(params: TalkListParams = {}, signal?: AbortSignal): Promise<TalkListResponse> {
  return apiRequest(`/talks${serializeTalkParams(params)}`, { signal });
}

export function getTalk(talkId: string, signal?: AbortSignal): Promise<TalkSummary> {
  return apiRequest(`/talks/${encodeURIComponent(talkId)}`, { signal });
}

export function getCatalogFacets(signal?: AbortSignal): Promise<CatalogFacetsResponse> {
  return apiRequest("/talks/facets", { signal });
}

export function getSimilarTalkRecommendations(
  talkId: string,
  limit = 5,
  signal?: AbortSignal,
): Promise<RecommendationResponse> {
  const query = new URLSearchParams({ limit: String(limit) });
  return apiRequest(`/talks/${encodeURIComponent(talkId)}/recommendations?${query}`, { signal });
}

export function getInterestRecommendations(
  request: InterestRecommendationRequest,
  signal?: AbortSignal,
): Promise<RecommendationResponse> {
  return apiRequest("/recommendations/interests", { method: "POST", body: request, signal });
}

export function getBackendHealth(signal?: AbortSignal): Promise<HealthResponse> {
  return apiRequest(HEALTH_URL, { baseUrl: "", signal });
}

export function getApiErrorMessage(error: unknown): string {
  return error instanceof ApiError ? error.message : "Something went wrong while contacting TEDWise.";
}
