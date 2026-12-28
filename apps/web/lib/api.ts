const API_BASE = "/api/v1";

export const SUBSCRIPTION_REQUIRED_EVENT = "fcartel:subscription-required";

export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
    public issues?: unknown,
    public code?: string,
    public needs?: string[],
  ) {
    super(message);
  }
}

/**
 * The restaurant's bill controls can hold a change back until a reason is
 * given or an approver enters their PIN (code REASON_REQUIRED /
 * APPROVAL_REQUIRED / APPROVAL_FAILED). A dialog mounted in the dashboard
 * registers here; it returns the fields to add to the request body (reason,
 * approval) and the request is sent again, or null when the person cancels.
 */
export interface BillGateAsk {
  code: "REASON_REQUIRED" | "APPROVAL_REQUIRED" | "APPROVAL_FAILED";
  message: string;
  needs?: string[];
}
type BillGate = (ask: BillGateAsk) => Promise<Record<string, unknown> | null>;
let billGate: BillGate | null = null;
export function setBillGate(gate: BillGate | null) {
  billGate = gate;
}
const GATE_CODES = new Set(["REASON_REQUIRED", "APPROVAL_REQUIRED", "APPROVAL_FAILED"]);

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  try {
    return await send<T>(path, options);
  } catch (err) {
    if (!(err instanceof ApiError) || !err.code || !GATE_CODES.has(err.code) || !billGate) throw err;
    if (options.body instanceof FormData) throw err;
    const extra = await billGate({ code: err.code as BillGateAsk["code"], message: err.message, needs: err.needs });
    if (!extra) throw new ApiError("Not done - it needs approval", err.status, undefined, "GATE_CANCELLED");
    let body: Record<string, unknown> = {};
    try {
      body = options.body ? (JSON.parse(String(options.body)) as Record<string, unknown>) : {};
    } catch {
      throw err;
    }
    // Again through request(): a wrong PIN asks once more.
    return request<T>(path, { ...options, body: JSON.stringify({ ...body, ...extra }) });
  }
}

async function send<T>(path: string, options: RequestInit = {}): Promise<T> {
  // A FormData body (file upload) must NOT get a manual Content-Type — the
  // browser sets one with the multipart boundary itself; forcing
  // application/json here makes the upload arrive unparseable server-side.
  const isFormData = options.body instanceof FormData;
  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    credentials: "include",
    headers: {
      ...(isFormData ? {} : { "Content-Type": "application/json" }),
      ...options.headers,
    },
  });

  if (!res.ok) {
    const body = await res.json().catch(() => ({ message: res.statusText }));
    // The restaurant's subscription lapsed mid-session: let SubscriptionGate
    // re-check and show the plan picker instead of a page full of errors.
    if (res.status === 402 && typeof window !== "undefined") {
      window.dispatchEvent(new Event(SUBSCRIPTION_REQUIRED_EVENT));
    }
    throw new ApiError(body.message ?? "Request failed", res.status, body.issues, body.code, body.needs);
  }

  if (res.status === 204) return undefined as T;
  return res.json();
}

export const api = {
  get: <T>(path: string) => request<T>(path),
  post: <T>(path: string, body?: unknown) =>
    request<T>(path, { method: "POST", body: body ? JSON.stringify(body) : undefined }),
  patch: <T>(path: string, body?: unknown) =>
    request<T>(path, { method: "PATCH", body: body ? JSON.stringify(body) : undefined }),
  put: <T>(path: string, body?: unknown) =>
    request<T>(path, { method: "PUT", body: body ? JSON.stringify(body) : undefined }),
  delete: <T>(path: string) => request<T>(path, { method: "DELETE" }),
  postForm: <T>(path: string, form: FormData) => request<T>(path, { method: "POST", body: form }),
  upload: <T>(path: string, file: File) => {
    const formData = new FormData();
    formData.append("file", file);
    return request<T>(path, { method: "POST", body: formData });
  },
};
