const configuredBackendUrl = import.meta.env.VITE_TEDWISE_API_URL?.trim().replace(/\/+$/, "") ?? "";

function appendApiVersion(baseUrl: string): string {
  return baseUrl.endsWith("/api/v1") ? baseUrl : `${baseUrl}/api/v1`;
}

/** Local development uses Vite's same-origin proxy; production uses the configured backend origin. */
export const API_BASE_URL = import.meta.env.DEV
  ? "/api/v1"
  : appendApiVersion(configuredBackendUrl);

export const HEALTH_URL = import.meta.env.DEV
  ? "/health/live"
  : `${configuredBackendUrl}/health/live`;

export const DEFAULT_API_TIMEOUT_MS = 10_000;
