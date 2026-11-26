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
  readonly gatewayMode: "frontend_pending_gateway";
  readonly message: string;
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
