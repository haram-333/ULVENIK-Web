/**
 * Canonical route map separating Entry/Auth, Workspace (Core/Sport/Trainer),
 * and the strictly isolated Administrative Portal.
 */
export const APP_ROUTES = {
  root: "/",
  welcome: "/welcome",
  onboarding: "/onboarding",
  login: "/login",
  register: "/register",
  verifyEmail: "/verify-email",
  forgotPassword: "/forgot-password",
  resetPassword: "/reset-password",
  lock: "/lock",

  privacy: "/privacy",
  terms: "/terms",
  about: "/about",

  // 5 Canonical Authenticated Navigation Tabs
  home: "/home",
  dogs: "/dogs",
  training: "/training",
  timeline: "/timeline",
  more: "/more",

  // Contextual Workspace Routes (accessed inside tabs/hub without expanding top-level nav)
  calendar: "/calendar",
  goals: "/goals",
  search: "/search",
  notifications: "/notifications",
  trainer: "/trainer",
  trainerClients: "/trainer/clients",
  subscription: "/more/subscription",
  billingHistory: "/more/subscription/billing-history",
  settings2fa: "/more/security/2fa",
} as const;

export const ADMIN_ROUTES = {
  dashboard: "/admin",
  users: "/admin/users",
  support: "/admin/support",
  bugs: "/admin/bugs",
  featureRequests: "/admin/feature-requests",
  featureFlags: "/admin/feature-flags",
  releases: "/admin/releases",
  monitoring: "/admin/monitoring",
  auditLogs: "/admin/audit-logs",
} as const;
