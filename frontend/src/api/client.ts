// The purpose of this file is to wrap fetch with JSON handling, API error parsing, and session cookies.

export class ApiError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

interface ErrorBody {
  error?: unknown;
}

const parseErrorMessage = async (response: Response): Promise<string> => {
  const fallback = response.statusText || `Request failed (${response.status})`;
  const text = await response.text();
  if (!text) return fallback;

  try {
    const data = JSON.parse(text) as ErrorBody;
    if (typeof data.error === "string" && data.error.trim().length > 0) {
      return data.error;
    }
  } catch {
    // Non-JSON response body (e.g. proxy error page)
  }

  return fallback;
};

export const apiFetch = async <T>(
  path: string,
  options: RequestInit = {},
): Promise<T> => {
  const headers = new Headers(options.headers);
  const hasBody = options.body !== undefined && options.body !== null;
  const isFormData =
    typeof FormData !== "undefined" && options.body instanceof FormData;

  if (hasBody && !isFormData && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  // IMPORTANT_NOTE(shenukp1) Dec 30, 2026:
  // Always send credentials so the browser attaches the HttpOnly `sid` cookie
  // automatically across the Vite/Nginx `/api` proxy.
  const response = await fetch(path, {
    ...options,
    headers,
    credentials: "include",
  });

  if (!response.ok) {
    throw new ApiError(response.status, await parseErrorMessage(response));
  }

  if (response.status === 204) {
    return undefined as T;
  }

  const text = await response.text();
  if (!text) {
    return undefined as T;
  }

  return JSON.parse(text) as T;
};
