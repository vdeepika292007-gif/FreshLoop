const API_BASE = import.meta.env.VITE_API_URL || '/api';

export class ApiError extends Error {
  public statusCode: number;
  public code?: string;
  public details?: unknown;

  constructor(message: string, statusCode: number, details?: unknown, code?: string) {
    super(message);
    this.name = 'ApiError';
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }
}

let activeOrgId: string | null = localStorage.getItem('freshloop_org_id');

export function setActiveOrganizationId(orgId: string | null) {
  activeOrgId = orgId;
  if (orgId) {
    localStorage.setItem('freshloop_org_id', orgId);
  } else {
    localStorage.removeItem('freshloop_org_id');
  }
}

export function getActiveOrganizationId(): string | null {
  return activeOrgId || localStorage.getItem('freshloop_org_id');
}

export async function apiRequest<T>(
  endpoint: string,
  options: RequestInit = {}
): Promise<T> {
  const url = `${API_BASE}${endpoint.startsWith('/') ? endpoint : `/${endpoint}`}`;

  const isFormData = typeof FormData !== 'undefined' && options.body instanceof FormData;
  const headers = new Headers(options.headers || {});
  if (!isFormData && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const currentOrgId = getActiveOrganizationId();
  if (currentOrgId) {
    headers.set('X-Organization-Id', currentOrgId);
  }

  const response = await fetch(url, {
    ...options,
    headers,
    credentials: 'include', // HttpOnly cookie session
    cache: 'no-store',
  });

  if (response.status === 204) {
    return {} as T;
  }

  let body: any;
  try {
    body = await response.json();
  } catch (err) {
    if (!response.ok) {
      if (response.status >= 500) {
        throw new ApiError(
          `Server or proxy error (HTTP ${response.status}). Ensure the Node.js backend (port 4000) and MongoDB are running.`,
          response.status
        );
      }
      throw new ApiError(`HTTP error ${response.status}`, response.status);
    }
    return {} as T;
  }

  if (!response.ok) {
    const errObj = typeof body?.error === 'object' && body?.error !== null ? body.error : null;
    const rawDetails = errObj?.fieldErrors ?? errObj?.details ?? body?.details;
    let detailMsg = '';
    if (Array.isArray(rawDetails) && rawDetails.length > 0) {
      detailMsg = rawDetails
        .map((d: any) => (d?.path ? `${d.path}: ${d.message}` : d?.message))
        .filter(Boolean)
        .join('; ');
    } else if (rawDetails && typeof rawDetails === 'object') {
      detailMsg = Object.entries(rawDetails)
        .flatMap(([k, v]) => (Array.isArray(v) ? v.map((m) => `${k}: ${m}`) : []))
        .filter(Boolean)
        .join('; ');
    }
    const errorMsg =
      detailMsg ||
      errObj?.message ||
      body?.message ||
      (typeof body?.error === 'string' ? body.error : '') ||
      `Request failed with status ${response.status}`;
    throw new ApiError(errorMsg, response.status, rawDetails, errObj?.code);
  }

  return body as T;
}

export const api = {
  get: <T>(url: string, options?: RequestInit) => apiRequest<T>(url, { ...options, method: 'GET' }),
  post: <T>(url: string, data?: unknown, options?: RequestInit) =>
    apiRequest<T>(url, { ...options, method: 'POST', body: data ? JSON.stringify(data) : undefined }),
  put: <T>(url: string, data?: unknown, options?: RequestInit) =>
    apiRequest<T>(url, { ...options, method: 'PUT', body: data ? JSON.stringify(data) : undefined }),
  patch: <T>(url: string, data?: unknown, options?: RequestInit) =>
    apiRequest<T>(url, { ...options, method: 'PATCH', body: data ? JSON.stringify(data) : undefined }),
  delete: <T>(url: string, options?: RequestInit) => apiRequest<T>(url, { ...options, method: 'DELETE' }),
};

export async function downloadAuthorizedFile(endpoint: string, fallbackFilename: string): Promise<void> {
  const url = `${API_BASE}${endpoint.startsWith('/') ? endpoint : `/${endpoint}`}`;
  const headers = new Headers();
  const currentOrgId = getActiveOrganizationId();
  if (currentOrgId) {
    headers.set('X-Organization-Id', currentOrgId);
  }

  const response = await fetch(url, {
    method: 'GET',
    headers,
    credentials: 'include',
    cache: 'no-store',
  });

  if (!response.ok) {
    let errorMsg = `Download failed (HTTP ${response.status})`;
    try {
      const body = await response.json();
      errorMsg = body?.error?.message || body?.message || errorMsg;
    } catch {
      // Non-JSON error response
    }
    throw new ApiError(errorMsg, response.status);
  }

  const blob = await response.blob();
  const objectUrl = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = objectUrl;
  anchor.download = fallbackFilename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(objectUrl);
}
