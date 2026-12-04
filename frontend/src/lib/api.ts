const API_BASE = import.meta.env.VITE_API_URL || '/api';

export class ApiError extends Error {
  public statusCode: number;
  public details?: unknown;

  constructor(message: string, statusCode: number, details?: unknown) {
    super(message);
    this.name = 'ApiError';
    this.statusCode = statusCode;
    this.details = details;
  }
}

let activeToken: string | null = localStorage.getItem('freshloop_token');
let activeOrgId: string | null = localStorage.getItem('freshloop_org_id');

export function setAuthToken(token: string | null) {
  activeToken = token;
  if (token) {
    localStorage.setItem('freshloop_token', token);
  } else {
    localStorage.removeItem('freshloop_token');
  }
}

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
  
  const headers = new Headers(options.headers || {});
  headers.set('Content-Type', 'application/json');

  if (activeToken) {
    headers.set('Authorization', `Bearer ${activeToken}`);
  }

  const currentOrgId = getActiveOrganizationId();
  if (currentOrgId) {
    headers.set('X-Organization-Id', currentOrgId);
  }

  const response = await fetch(url, {
    ...options,
    headers,
    credentials: 'include', // Support HttpOnly cookies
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
    const detailMsg = Array.isArray(body?.details) && body.details.length > 0
      ? body.details.map((d: any) => d?.message).filter(Boolean).join(', ')
      : '';
    const errorMsg = detailMsg || body?.message || body?.error || `Request failed with status ${response.status}`;
    throw new ApiError(errorMsg, response.status, body?.details);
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
