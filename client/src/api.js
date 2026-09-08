const API_BASE = import.meta.env.VITE_API_BASE || "/api";

export function getToken() {
  return localStorage.getItem("trial_token");
}

export function setToken(token) {
  if (token) localStorage.setItem("trial_token", token);
  else localStorage.removeItem("trial_token");
}

export async function request(path, options = {}) {
  const headers = { ...(options.headers || {}) };
  if (options.body) headers["Content-Type"] = "application/json";
  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;

  const response = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
    body: options.body ? JSON.stringify(options.body) : undefined
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok || payload.code !== 0) {
    const error = new Error(payload.message || "请求失败");
    error.code = payload.code;
    error.data = payload.data || {};
    if (String(payload.code).startsWith("LICENSE_")) window.dispatchEvent(new CustomEvent("license-required", { detail: payload }));
    if (payload.code === "UPGRADE_REQUIRED") {
      error.code = "UPGRADE_REQUIRED";
      error.upgrade = payload.data || {};
    }
    if (payload.code === "QUOTA_EXHAUSTED") {
      error.code = "QUOTA_EXHAUSTED";
      error.data = payload.data || {};
    }
    throw error;
  }
  return payload.data;
}
