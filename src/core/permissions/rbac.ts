/**
 * Role-Based Access Control & Pack Entitlements (Backend Architecture Part 4).
 * Enforces the unified Dog model (only "My Dogs" and "Client Dogs", never "Sport Dogs").
 */

export type PlatformRole = "user" | "beta_tester" | "moderator" | "administrator";

export type PackEntitlement = "core" | "sport_pack" | "trainer_pack";

export type DogOwnershipGroup = "my_dogs" | "client_dogs";

export interface EntitlementState {
  readonly role: PlatformRole;
  readonly activePacks: readonly PackEntitlement[];
  readonly subscriptionStatus:
    | "active"
    | "free_trial"
    | "cancelled_grace"
    | "payment_issue"
    | "expired";
  readonly billingCycle: "monthly" | "annual" | "none";
  readonly purchasePlatform:
    | "web"
    | "apple_app_store"
    | "google_play"
    | "redeem_code"
    | "none";
  readonly renewalDateIso: string | null;
}

export const DEFAULT_CORE_ENTITLEMENTS: EntitlementState = {
  role: "user",
  activePacks: ["core"],
  subscriptionStatus: "active",
  billingCycle: "none",
  purchasePlatform: "none",
  renewalDateIso: null,
};

export function hasSportPack(state: EntitlementState): boolean {
  return (
    state.activePacks.includes("sport_pack") &&
    state.subscriptionStatus !== "expired"
  );
}

export function hasTrainerPack(state: EntitlementState): boolean {
  return (
    state.activePacks.includes("trainer_pack") &&
    state.subscriptionStatus !== "expired"
  );
}

export function canAccessAdminPortal(role: PlatformRole): boolean {
  return role === "administrator" || role === "moderator";
}

export function allowedDogOwnershipGroups(
  state: EntitlementState,
): readonly DogOwnershipGroup[] {
  return hasTrainerPack(state) ? ["my_dogs", "client_dogs"] : ["my_dogs"];
}
