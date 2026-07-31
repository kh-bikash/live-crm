const BASE = import.meta.env.VITE_API_URL ?? '';
const TOKEN_KEY = 'livecrm.token';

export const getToken = () => localStorage.getItem(TOKEN_KEY);
export const setToken = (token) =>
  token ? localStorage.setItem(TOKEN_KEY, token) : localStorage.removeItem(TOKEN_KEY);

export class ApiError extends Error {
  constructor(status, message, details) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

async function request(path, { method = 'GET', body, auth = true } = {}) {
  const token = getToken();
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(auth && token ? { Authorization: `Bearer ${token}` } : {}),
    },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });

  if (res.status === 204) return null;

  const text = await res.text();
  const data = text ? JSON.parse(text) : null;

  if (!res.ok) {
    // An expired/invalid token means the session is over — bounce to login.
    if (res.status === 401 && auth) {
      setToken(null);
      if (!location.pathname.startsWith('/login')) location.assign('/login');
    }
    throw new ApiError(res.status, data?.error ?? `Request failed (${res.status})`, data?.details);
  }
  return data;
}

export const api = {
  login: (email, password) =>
    request('/api/auth/login', { method: 'POST', body: { email, password }, auth: false }),
  me: () => request('/api/auth/me'),
  meta: () => request('/api/meta', { auth: false }),

  users: () => request('/api/users'),

  companies: (params = {}) => request(`/api/companies${qs(params)}`),
  company: (id) => request(`/api/companies/${id}`),
  createCompany: (body) => request('/api/companies', { method: 'POST', body }),
  updateCompany: (id, body) => request(`/api/companies/${id}`, { method: 'PATCH', body }),
  deleteCompany: (id) => request(`/api/companies/${id}`, { method: 'DELETE' }),

  contacts: (params = {}) => request(`/api/contacts${qs(params)}`),
  contact: (id) => request(`/api/contacts/${id}`),
  createContact: (body) => request('/api/contacts', { method: 'POST', body }),
  updateContact: (id, body) => request(`/api/contacts/${id}`, { method: 'PATCH', body }),
  deleteContact: (id) => request(`/api/contacts/${id}`, { method: 'DELETE' }),

  myAssignments: () => request('/api/assignments/mine'),
  assign: (body) => request('/api/assignments', { method: 'POST', body }),
  unassign: (id) => request(`/api/assignments/${id}`, { method: 'DELETE' }),

  notifications: (params = {}) => request(`/api/notifications${qs(params)}`),
  unreadCount: () => request('/api/notifications/unread-count'),
  markRead: (id) => request(`/api/notifications/${id}/read`, { method: 'PATCH' }),
  markAllRead: () => request('/api/notifications/read-all', { method: 'POST' }),

  jobs: () => request('/api/jobs'),
  queueDigest: (userId) => request('/api/jobs/digest', { method: 'POST', body: { userId } }),
  runSweep: () => request('/api/jobs/sweep', { method: 'POST' }),
  realtimeStatus: () => request('/api/realtime/status'),
};

function qs(params) {
  const entries = Object.entries(params).filter(
    ([, value]) => value !== undefined && value !== null && value !== '',
  );
  return entries.length ? `?${new URLSearchParams(entries)}` : '';
}
