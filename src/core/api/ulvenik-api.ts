"use client";

export const ULVENIK_API_BASE_URL = (
  process.env.NEXT_PUBLIC_ULVENIK_API_URL ?? "/api/v1"
).replace(/\/+$/, "");

const API_SESSION_KEY = "ulvenik.api.session.v1";
const API_DEVICE_KEY = "ulvenik.api.device_id.v1";

export class UlvenikApiError extends Error {
  readonly statusCode: number;
  readonly code: string;

  constructor(statusCode: number, code: string, message: string) {
    super(message);
    this.name = "UlvenikApiError";
    this.statusCode = statusCode;
    this.code = code;
  }
}

export interface ApiUserSnapshot {
  readonly id: string;
  readonly email: string;
  readonly firstName?: string | null;
  readonly lastName?: string | null;
  readonly displayName?: string | null;
  readonly emailVerified?: boolean;
  readonly twoFactorEnabled?: boolean;
  readonly role?: string;
}

export interface ApiSessionState {
  readonly accessToken: string;
  readonly refreshToken: string;
  readonly user: ApiUserSnapshot | null;
  readonly entitlements: readonly string[];
}

function createUuid(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === "x" ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export function getWebDeviceId(): string {
  if (typeof window === "undefined") return "web-browser-primary";
  try {
    let id = window.localStorage.getItem(API_DEVICE_KEY);
    if (!id) {
      id = createUuid();
      window.localStorage.setItem(API_DEVICE_KEY, id);
    }
    return id;
  } catch {
    return "web-browser-primary";
  }
}

export function readApiSession(): ApiSessionState | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(API_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<ApiSessionState>;
    if (!parsed.accessToken || !parsed.refreshToken) return null;
    return {
      accessToken: parsed.accessToken,
      refreshToken: parsed.refreshToken,
      user: parsed.user ?? null,
      entitlements: Array.isArray(parsed.entitlements) ? parsed.entitlements : ["CORE"],
    };
  } catch {
    return null;
  }
}

export function isBackendAuthenticated(): boolean {
  return readApiSession() !== null;
}

export function writeApiSession(next: ApiSessionState): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(API_SESSION_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota errors
  }
}

export function clearApiSession(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(API_SESSION_KEY);
  } catch {
    // Ignore storage errors
  }
}

export function saveAuthEnvelope(data: Record<string, unknown>): ApiSessionState {
  const prev = readApiSession();
  const accessToken =
    typeof data.access_token === "string"
      ? data.access_token
      : typeof data.accessToken === "string"
        ? data.accessToken
        : prev?.accessToken ?? "";
  const refreshToken =
    typeof data.refresh_token === "string"
      ? data.refresh_token
      : typeof data.refreshToken === "string"
        ? data.refreshToken
        : prev?.refreshToken ?? "";
  const rawUser =
    data.user && typeof data.user === "object"
      ? (data.user as Record<string, unknown>)
      : null;
  const user: ApiUserSnapshot | null = rawUser
    ? {
        id: String(rawUser.id ?? prev?.user?.id ?? ""),
        email: String(rawUser.email ?? prev?.user?.email ?? ""),
        firstName:
          rawUser.firstName != null
            ? String(rawUser.firstName)
            : rawUser.first_name != null
              ? String(rawUser.first_name)
              : prev?.user?.firstName,
        lastName:
          rawUser.lastName != null
            ? String(rawUser.lastName)
            : rawUser.last_name != null
              ? String(rawUser.last_name)
              : prev?.user?.lastName,
        displayName:
          rawUser.displayName != null
            ? String(rawUser.displayName)
            : rawUser.display_name != null
              ? String(rawUser.display_name)
              : prev?.user?.displayName,
        emailVerified:
          typeof rawUser.emailVerified === "boolean"
            ? rawUser.emailVerified
            : typeof rawUser.email_verified === "boolean"
              ? rawUser.email_verified
              : prev?.user?.emailVerified,
        twoFactorEnabled:
          typeof rawUser.twoFactorEnabled === "boolean"
            ? rawUser.twoFactorEnabled
            : typeof rawUser.two_factor_enabled === "boolean"
              ? rawUser.two_factor_enabled
              : prev?.user?.twoFactorEnabled,
        role: rawUser.role != null ? String(rawUser.role) : prev?.user?.role,
      }
    : prev?.user ?? null;

  const rawEnts = Array.isArray(data.entitlements)
    ? data.entitlements.map((e) => String(e).toUpperCase())
    : prev?.entitlements ?? ["CORE"];

  const next: ApiSessionState = {
    accessToken,
    refreshToken,
    user,
    entitlements: rawEnts.includes("CORE") ? rawEnts : ["CORE", ...rawEnts],
  };
  writeApiSession(next);
  return next;
}

let inflightRefresh: Promise<boolean> | null = null;

async function refreshAccessToken(): Promise<boolean> {
  if (inflightRefresh) return inflightRefresh;
  inflightRefresh = (async () => {
    const current = readApiSession();
    if (!current?.refreshToken) return false;
    try {
      const res = await fetch(`${ULVENIK_API_BASE_URL}/auth/refresh`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({
          refreshToken: current.refreshToken,
          deviceId: getWebDeviceId(),
        }),
      });
      if (!res.ok) {
        clearApiSession();
        return false;
      }
      const json = (await res.json()) as Record<string, unknown>;
      const payload =
        json.data && typeof json.data === "object"
          ? (json.data as Record<string, unknown>)
          : json;
      saveAuthEnvelope(payload);
      return true;
    } catch {
      return false;
    } finally {
      inflightRefresh = null;
    }
  })();
  return inflightRefresh;
}

export async function apiRequest<T = Record<string, unknown>>(
  method: "GET" | "POST" | "PATCH" | "PUT" | "DELETE",
  path: string,
  options?: {
    body?: Record<string, unknown>;
    authenticated?: boolean;
    retryOnUnauthorized?: boolean;
  },
): Promise<T> {
  const authenticated = options?.authenticated ?? true;
  const retryOnUnauthorized = options?.retryOnUnauthorized ?? true;
  const session = readApiSession();

  const headers: Record<string, string> = {
    Accept: "application/json",
  };
  if (options?.body !== undefined) {
    headers["Content-Type"] = "application/json";
  }
  if (authenticated && session?.accessToken) {
    headers.Authorization = `Bearer ${session.accessToken}`;
  }

  let res: Response;
  try {
    res = await fetch(`${ULVENIK_API_BASE_URL}${path}`, {
      method,
      headers,
      body: options?.body !== undefined ? JSON.stringify(options.body) : undefined,
    });
  } catch (err) {
    const msg =
      err instanceof Error
        ? err.message
        : "Unable to reach ULVENIK servers. Check your connection and try again.";
    throw new UlvenikApiError(0, "NETWORK_ERROR", msg);
  }

  if (res.status === 401 && authenticated && retryOnUnauthorized) {
    const refreshed = await refreshAccessToken();
    if (refreshed) {
      return apiRequest<T>(method, path, {
        body: options?.body,
        authenticated: true,
        retryOnUnauthorized: false,
      });
    }
  }

  const text = await res.text();
  let parsed: Record<string, unknown> = {};
  if (text.trim()) {
    try {
      parsed = JSON.parse(text) as Record<string, unknown>;
    } catch {
      parsed = { message: text };
    }
  }

  if (!res.ok) {
    const errObj =
      parsed.error && typeof parsed.error === "object"
        ? (parsed.error as Record<string, unknown>)
        : parsed;
    const code = String(errObj.code ?? parsed.code ?? "API_ERROR");
    const rawMsg = errObj.message ?? parsed.message ?? `Request failed (${res.status})`;
    const message = Array.isArray(rawMsg) ? rawMsg.join(" ") : String(rawMsg);
    throw new UlvenikApiError(res.status, code, message);
  }

  if ("data" in parsed && parsed.success !== false) {
    return parsed.data as T;
  }
  return parsed as T;
}

export const ulvenikApi = {
  async register(params: {
    email: string;
    password: string;
    firstName?: string;
    lastName?: string;
    displayName?: string;
  }) {
    const data = await apiRequest<Record<string, unknown>>("POST", "/auth/register", {
      authenticated: false,
      body: {
        ...params,
        deviceId: getWebDeviceId(),
        deviceName: "ULVENIK Web",
        platform: "WEB",
        appVersion: "1.0.0",
      },
    });
    return saveAuthEnvelope(data);
  },

  async login(params: {
    email: string;
    password: string;
    totpCode?: string;
    recoveryCode?: string;
  }) {
    const data = await apiRequest<Record<string, unknown>>("POST", "/auth/login", {
      authenticated: false,
      body: {
        ...params,
        deviceId: getWebDeviceId(),
        deviceName: "ULVENIK Web",
        platform: "WEB",
        appVersion: "1.0.0",
      },
    });
    return saveAuthEnvelope(data);
  },

  async signInWithFirebase(params: {
    idToken: string;
    firstName?: string;
    lastName?: string;
  }) {
    const data = await apiRequest<Record<string, unknown>>("POST", "/auth/firebase", {
      authenticated: false,
      body: {
        ...params,
        deviceId: getWebDeviceId(),
        deviceName: "ULVENIK Web",
        platform: "WEB",
        appVersion: "1.0.0",
      },
    });
    return saveAuthEnvelope(data);
  },

  async logout() {
    try {
      if (isBackendAuthenticated()) {
        await apiRequest("POST", "/auth/logout");
      }
    } catch {
      // Clear locally even when offline
    } finally {
      clearApiSession();
    }
  },

  getMe() {
    return apiRequest<Record<string, unknown>>("GET", "/users/me");
  },

  resendVerification() {
    return apiRequest<Record<string, unknown>>("POST", "/auth/resend-verification");
  },

  forgotPassword(email: string) {
    return apiRequest<Record<string, unknown>>("POST", "/auth/forgot-password", {
      authenticated: false,
      body: { email },
    });
  },

  resetPassword(token: string, newPassword: string) {
    return apiRequest<Record<string, unknown>>("POST", "/auth/reset-password", {
      authenticated: false,
      body: { token, newPassword },
    });
  },

  changePassword(currentPassword: string, newPassword: string) {
    return apiRequest<Record<string, unknown>>("POST", "/auth/change-password", {
      body: { currentPassword, newPassword },
    });
  },

  listDevices() {
    return apiRequest<Array<Record<string, unknown>>>("GET", "/auth/devices");
  },

  revokeDevice(deviceId: string) {
    return apiRequest<Record<string, unknown>>("DELETE", `/auth/devices/${deviceId}`);
  },

  setup2fa() {
    return apiRequest<Record<string, unknown>>("POST", "/auth/2fa/setup");
  },

  enable2fa(totpCode: string) {
    return apiRequest<Record<string, unknown>>("POST", "/auth/2fa/enable", {
      body: { totpCode },
    });
  },

  disable2fa(totpCode: string) {
    return apiRequest<Record<string, unknown>>("POST", "/auth/2fa/disable", {
      body: { totpCode },
    });
  },

  requestDeleteAccount(reason?: string) {
    return apiRequest<Record<string, unknown>>("POST", "/users/me/delete-request", {
      body: reason ? { reason } : {},
    });
  },

  getSubscriptionStatus() {
    return apiRequest<Record<string, unknown>>("GET", "/subscriptions/status");
  },

  createStripeCheckout(params: {
    tier: "SPORT_PACK" | "TRAINER_PACK";
    successUrl: string;
    cancelUrl: string;
  }) {
    return apiRequest<Record<string, unknown>>("POST", "/subscriptions/checkout", {
      body: params,
    });
  },

  restorePurchases() {
    return apiRequest<Record<string, unknown>>("POST", "/subscriptions/restore");
  },

  redeemPromoCode(code: string) {
    return apiRequest<Record<string, unknown>>("POST", "/subscriptions/redeem", {
      body: { code: code.trim().toUpperCase() },
    });
  },

  submitSupportTicket(params: {
    category: string;
    subject: string;
    description: string;
    contactEmail?: string;
    diagnostics?: Record<string, unknown>;
  }) {
    return apiRequest<Record<string, unknown>>("POST", "/support/tickets", {
      body: params,
    });
  },

  syncPush(operations: Array<Record<string, unknown>>) {
    return apiRequest<Record<string, unknown>>("POST", "/sync/push", {
      body: {
        deviceId: getWebDeviceId(),
        operations,
      },
    });
  },

  syncPull(since?: string) {
    const query = since ? `?since=${encodeURIComponent(since)}` : "";
    return apiRequest<Record<string, unknown>>("GET", `/sync/pull${query}`);
  },
};
