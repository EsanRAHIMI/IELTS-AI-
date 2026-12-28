"use client";

const BASE = (process.env.NEXT_PUBLIC_API_BASE_URL?.trim() ||
  (process.env.NODE_ENV === "production" ? "/api" : "http://localhost:8010")).replace(/\/+$/, "");
const TOKEN_KEY = "ielts_token";

export function getToken(): string | null {
  if (typeof window === "undefined") return null;
  return window.localStorage.getItem(TOKEN_KEY);
}

export function setToken(token: string | null) {
  if (typeof window === "undefined") return;
  if (token) window.localStorage.setItem(TOKEN_KEY, token);
  else window.localStorage.removeItem(TOKEN_KEY);
}

export class ApiError extends Error {
  status: number;
  detail: unknown;

  constructor(message: string, status: number, detail?: unknown) {
    super(message);
    this.status = status;
    this.detail = detail ?? message;
  }
}

type Options = {
  method?: string;
  body?: unknown;
  formData?: FormData;
  query?: Record<string, string | number | boolean | undefined>;
};

export async function api<T = any>(path: string, opts: Options = {}): Promise<T> {
  const { method = "GET", body, formData, query } = opts;
  const url = new URL(BASE + path, typeof window === "undefined" ? undefined : window.location.origin);
  if (query) {
    for (const [k, v] of Object.entries(query)) {
      if (v !== undefined && v !== "" && v !== null) url.searchParams.set(k, String(v));
    }
  }
  const headers: Record<string, string> = {};
  const token = getToken();
  if (token) headers["Authorization"] = `Bearer ${token}`;

  let payload: BodyInit | undefined;
  if (formData) {
    payload = formData;
  } else if (body !== undefined) {
    headers["Content-Type"] = "application/json";
    payload = JSON.stringify(body);
  }

  const res = await fetch(url.toString(), { method, headers, body: payload });
  if (res.status === 401 && typeof window !== "undefined") {
    setToken(null);
    if (!window.location.pathname.startsWith("/login") && window.location.pathname !== "/") {
      window.location.href = "/";
    }
  }
  if (!res.ok) {
    let detail: unknown = res.statusText;
    let message = res.statusText;
    try {
      const data = await res.json();
      detail = data.detail ?? data.message ?? detail;
      if (typeof detail === "string") {
        message = detail;
      } else if (Array.isArray(detail)) {
        message = detail.map((e: { msg?: string }) => e.msg).filter(Boolean).join(" ") || message;
      }
    } catch {
      /* ignore */
    }
    throw new ApiError(message, res.status, detail);
  }
  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

function errorFromBody(status: number, statusText: string, data: unknown): ApiError {
  let detail: unknown = statusText || "Upload failed";
  let message = statusText || "Upload failed";
  if (data && typeof data === "object") {
    const record = data as { detail?: unknown; message?: unknown };
    detail = record.detail ?? record.message ?? detail;
    if (typeof detail === "string") {
      message = detail;
    } else if (Array.isArray(detail)) {
      message = detail.map((e: { msg?: string }) => e.msg).filter(Boolean).join(" ") || message;
    }
  }
  return new ApiError(message, status, detail);
}

/** POST multipart data and report browser upload percent (0–100). */
export function uploadWithProgress<T = any>(
  path: string,
  formData: FormData,
  onProgress: (percent: number) => void,
): Promise<T> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", BASE + path);
    const token = getToken();
    if (token) xhr.setRequestHeader("Authorization", `Bearer ${token}`);
    xhr.upload.onprogress = (ev) => {
      if (!ev.lengthComputable || ev.total <= 0) return;
      onProgress(Math.min(100, Math.round((ev.loaded / ev.total) * 100)));
    };
    xhr.onload = () => {
      let data: unknown;
      try {
        data = xhr.responseText ? JSON.parse(xhr.responseText) : undefined;
      } catch {
        data = undefined;
      }
      if (xhr.status === 401 && typeof window !== "undefined") {
        setToken(null);
        if (!window.location.pathname.startsWith("/login") && window.location.pathname !== "/") {
          window.location.href = "/";
        }
      }
      if (xhr.status >= 200 && xhr.status < 300) {
        resolve(data as T);
        return;
      }
      reject(errorFromBody(xhr.status, xhr.statusText, data));
    };
    xhr.onerror = () => reject(new ApiError("Upload failed", 0));
    xhr.onabort = () => reject(new ApiError("Upload failed", 0));
    xhr.send(formData);
  });
}

export const BASE_URL = BASE;
