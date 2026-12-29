import {
  isBackendAuthenticated,
  saveAuthEnvelope,
  ulvenikApi,
  UlvenikApiError,
} from "@/core/api/ulvenik-api";
import type { EntitlementState, PackEntitlement } from "../permissions/rbac";

export interface BillingInvoiceRecord {
  readonly id: string;
  readonly dateIso: string;
  readonly description: string;
  readonly amountFormatted: string;
  readonly status: "paid" | "refunded" | "pending";
  readonly platform: EntitlementState["purchasePlatform"];
  readonly receiptRef: string;
}

export interface RedeemCodeResult {
  readonly accepted: boolean;
  readonly message: string;
  readonly grantedPack?: PackEntitlement;
}

export interface ManagePlanResult {
  readonly handled: boolean;
  readonly gatewayMode: "frontend_pending_gateway" | "live_gateway";
  readonly message: string;
  readonly checkoutUrl?: string;
  readonly grantedPacks?: readonly PackEntitlement[];
}

/**
 * Clean PaymentProviderAdapter boundary.
 * No payment gateway (e.g. Stripe) is connected in frontend-only mode; UI invokes
 * this adapter cleanly without fake card forms or failed checkout crashes, so backend/
 * Stripe/IAP handlers drop into one file later without altering UI components.
 */
export interface PaymentProviderAdapter {
  getGatewayMode(): "frontend_pending_gateway" | "live_gateway";
  requestUpgrade(targetPack: PackEntitlement): Promise<ManagePlanResult>;
  requestRestorePurchases(): Promise<ManagePlanResult>;
  redeemPromoCode(code: string): Promise<RedeemCodeResult>;
  getInvoices(): Promise<readonly BillingInvoiceRecord[]>;
}

export const frontendBillingAdapter: PaymentProviderAdapter = {
  getGatewayMode() {
    return "frontend_pending_gateway";
  },
  async requestUpgrade(targetPack) {
    const label =
      targetPack === "sport_pack"
        ? "Sport Pack"
        : targetPack === "trainer_pack"
          ? "Trainer Pack"
          : "Ulvenik Core";
    return {
      handled: false,
      gatewayMode: "frontend_pending_gateway",
      message: `${label} checkout will connect once backend billing and payment gateway integration are enabled. Your existing records and offline data stay unaffected.`,
    };
  },
  async requestRestorePurchases() {
    return {
      handled: true,
      gatewayMode: "frontend_pending_gateway",
      message:
        "No external billing provider is connected in this frontend build. Account entitlements sync automatically once signed in to the live subscription service.",
    };
  },
  async redeemPromoCode(code) {
    const trimmed = code.trim();
    if (!trimmed) {
      return {
        accepted: false,
        message: "Enter a valid redemption code.",
      };
    }
    return {
      accepted: false,
      message:
        "Code verification requires live backend connectivity. Keep this code to redeem once connected.",
    };
  },
  async getInvoices() {
    return [];
  },
};

export function mapApiEntitlementsToPacks(
  list: readonly string[],
): PackEntitlement[] {
  const upper = new Set(list.map((s) => s.toUpperCase()));
  const packs: PackEntitlement[] = ["core"];
  if (upper.has("SPORT_PACK")) packs.push("sport_pack");
  if (upper.has("TRAINER_PACK")) packs.push("trainer_pack");
  return packs;
}

export const liveBillingAdapter: PaymentProviderAdapter = {
  getGatewayMode() {
    return isBackendAuthenticated() ? "live_gateway" : "frontend_pending_gateway";
  },
  async requestUpgrade(targetPack) {
    if (!isBackendAuthenticated()) {
      return frontendBillingAdapter.requestUpgrade(targetPack);
    }
    if (targetPack === "core") {
      return {
        handled: true,
        gatewayMode: "live_gateway",
        message: "Core Membership is active on your account.",
      };
    }
    const tier = targetPack === "trainer_pack" ? "TRAINER_PACK" : "SPORT_PACK";
    const origin =
      typeof window !== "undefined" ? window.location.origin : "https://ulvenik.com";
    try {
      const res = await ulvenikApi.createStripeCheckout({
        tier,
        successUrl: `${origin}/more/subscription?checkout=success`,
        cancelUrl: `${origin}/more/subscription?checkout=cancel`,
      });
      const checkoutUrl =
        typeof res.checkout_url === "string"
          ? res.checkout_url
          : typeof res.url === "string"
            ? res.url
            : typeof res.checkoutUrl === "string"
              ? res.checkoutUrl
              : undefined;
      if (checkoutUrl && typeof window !== "undefined") {
        window.location.assign(checkoutUrl);
      }
      return {
        handled: Boolean(checkoutUrl),
        gatewayMode: "live_gateway",
        checkoutUrl,
        message: checkoutUrl
          ? "Redirecting to Stripe Checkout…"
          : "Stripe Checkout session created.",
      };
    } catch (err) {
      return {
        handled: false,
        gatewayMode: "live_gateway",
        message:
          err instanceof UlvenikApiError
            ? err.message
            : "Unable to start Stripe Checkout right now.",
      };
    }
  },
  async requestRestorePurchases() {
    if (!isBackendAuthenticated()) {
      return frontendBillingAdapter.requestRestorePurchases();
    }
    try {
      const res = await ulvenikApi.restorePurchases();
      const status = await ulvenikApi.getSubscriptionStatus();
      const rawEnts = Array.isArray(status.entitlements)
        ? status.entitlements.map((e) => String(e))
        : Array.isArray(res.entitlements)
          ? res.entitlements.map((e) => String(e))
          : ["CORE"];
      saveAuthEnvelope({ entitlements: rawEnts });
      const grantedPacks = mapApiEntitlementsToPacks(rawEnts);
      return {
        handled: true,
        gatewayMode: "live_gateway",
        grantedPacks,
        message: "Refreshed your active packs from the ULVENIK server.",
      };
    } catch (err) {
      return {
        handled: false,
        gatewayMode: "live_gateway",
        message:
          err instanceof UlvenikApiError
            ? err.message
            : "Failed to restore purchases.",
      };
    }
  },
  async redeemPromoCode(code) {
    if (!isBackendAuthenticated()) {
      return frontendBillingAdapter.redeemPromoCode(code);
    }
    const trimmed = code.trim().toUpperCase();
    if (!trimmed) {
      return { accepted: false, message: "Enter a valid redemption code." };
    }
    try {
      const res = await ulvenikApi.redeemPromoCode(trimmed);
      const status = await ulvenikApi.getSubscriptionStatus();
      const rawEnts = Array.isArray(status.entitlements)
        ? status.entitlements.map((e) => String(e))
        : ["CORE"];
      saveAuthEnvelope({ entitlements: rawEnts });
      const packs = mapApiEntitlementsToPacks(rawEnts);
      const granted = packs.find((p) => p !== "core");
      return {
        accepted: true,
        grantedPack: granted,
        message:
          typeof res.message === "string"
            ? res.message
            : `Code ${trimmed} redeemed successfully.`,
      };
    } catch (err) {
      return {
        accepted: false,
        message:
          err instanceof UlvenikApiError
            ? err.message
            : "Could not redeem this code.",
      };
    }
  },
  async getInvoices() {
    if (!isBackendAuthenticated()) return [];
    try {
      const status = await ulvenikApi.getSubscriptionStatus();
      const raw = Array.isArray(status.invoices) ? status.invoices : [];
      return raw.map((inv) => {
        const m = inv as Record<string, unknown>;
        return {
          id: String(m.id ?? ""),
          dateIso: String(m.dateIso ?? m.createdAt ?? ""),
          description: String(m.description ?? "Subscription"),
          amountFormatted: String(m.amountFormatted ?? ""),
          status: (m.status === "refunded" || m.status === "pending" ? m.status : "paid"),
          platform: "web",
          receiptRef: String(m.receiptRef ?? m.id ?? ""),
        };
      });
    } catch {
      return [];
    }
  },
};
