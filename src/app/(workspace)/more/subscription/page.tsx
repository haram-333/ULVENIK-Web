"use client";

import type { Route } from "next";
import Link from "next/link";
import { useState } from "react";
import { frontendBillingAdapter } from "@/core/billing/payment-adapter";
import { APP_ROUTES } from "@/core/config/routes";
import {
  hasSportPack,
  hasTrainerPack,
  type PackEntitlement,
} from "@/core/permissions/rbac";
import {
  updateLocalAccountPacks,
  useActiveAccountContext,
} from "@/core/repositories/account-repository";
import { redeemCodeForAccount } from "@/core/repositories/admin-repository";
import { BrandLogo } from "@/design-system/brand/BrandLogo";
import { Button } from "@/design-system/components/Button";
import { Card } from "@/design-system/components/Card";
import { Container } from "@/design-system/components/Container";
import { UlvenikIcon } from "@/design-system/icons/UlvenikIcon";

const PACK_CARDS: ReadonlyArray<{
  readonly key: PackEntitlement;
  readonly name: string;
  readonly summary: string;
}> = [
  {
    key: "core",
    name: "Ulvenik Core",
    summary:
      "Unlimited dogs under My Dogs, Training, Strength & Conditioning, Health, Goals, Timeline, Calendar & Media.",
  },
  {
    key: "sport_pack",
    name: "Sport Pack",
    summary:
      "Dog-level Sport tab, user-created sports, multi-sport single session attribution, Sport Progress & Competitions.",
  },
  {
    key: "trainer_pack",
    name: "Trainer Pack",
    summary:
      "Trainer Workspace, single Trainer Profile, Client Directory (Pinned & Archived), Client Dogs, Homework, Private Notes, Access Controls & Split-Pane Reports.",
  },
];

export default function SubscriptionAndPacksPage() {
  const accountCtx = useActiveAccountContext();
  const [gatewayMessage, setGatewayMessage] = useState<string | null>(null);
  const [busyPack, setBusyPack] = useState<PackEntitlement | null>(null);
  const [redeemInput, setRedeemInput] = useState("");
  const [redeemBusy, setRedeemBusy] = useState(false);

  const sportEnabled = hasSportPack(accountCtx.entitlements);
  const trainerEnabled = hasTrainerPack(accountCtx.entitlements);

  const toggleLocalPack = async (pack: PackEntitlement) => {
    if (pack === "core") return;
    setBusyPack(pack);
    try {
      const current = new Set(accountCtx.entitlements.activePacks);
      if (current.has(pack)) current.delete(pack);
      else current.add(pack);
      await updateLocalAccountPacks({
        accountId: accountCtx.account?.id ?? accountCtx.ownerUserId,
        deviceId: accountCtx.deviceId,
        activePacks: [...current],
      });
    } finally {
      setBusyPack(null);
    }
  };

  return (
    <Container preset="settings" className="space-y-6 pb-12">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Link
            href={APP_ROUTES.more}
            aria-label="Back to More"
            className="inline-flex h-10 w-10 items-center justify-center rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-section)]"
          >
            <UlvenikIcon action="action.back" size={18} />
          </Link>
          <div>
            <p className="font-inter text-[12px] font-medium uppercase tracking-[0.08em] text-[var(--accent-mint)]">
              Account &amp; Entitlements
            </p>
            <h1 className="font-barlow text-[28px] font-extrabold uppercase leading-none sm:text-[34px]">
              Membership &amp; Packs
            </h1>
          </div>
        </div>
        <BrandLogo
          variant="mountain_svg"
          tone="auto"
          width={44}
          height={20}
          className="hidden sm:block"
        />
      </div>

      <Card padding="lg" className="space-y-2 border-[var(--accent-moss)]/50">
        <p className="font-barlow text-[18px] font-bold uppercase tracking-[0.04em]">
          Local Workspace Entitlements
        </p>
        <p className="font-inter text-[13px] leading-[1.6] text-[var(--text-secondary)]">
          External checkout connects through the PaymentProviderAdapter once backend billing is enabled. Meanwhile, you can activate Sport Pack and Trainer Pack locally here to use every Pack workflow cleanly without creating fake card charges.
        </p>
      </Card>

      {gatewayMessage ? (
        <Card padding="md" className="border-[var(--accent-mint)]/50 bg-[var(--bg-section)]">
          <p className="font-inter text-[13px] text-[var(--text-primary)]">
            {gatewayMessage}
          </p>
        </Card>
      ) : null}

      <div className="space-y-4">
        {PACK_CARDS.map((card) => {
          const isActive =
            card.key === "core"
              ? true
              : card.key === "sport_pack"
                ? sportEnabled
                : trainerEnabled;
          return (
            <Card key={card.key} padding="lg" className="space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="font-barlow text-[22px] font-bold uppercase tracking-[0.03em]">
                      {card.name}
                    </h2>
                    <span
                      className={`rounded-[6px] border px-2 py-0.5 font-inter text-[10px] font-semibold uppercase tracking-[0.06em] ${
                        isActive
                          ? "border-[var(--accent-mint)] bg-[var(--accent-primary)]/18 text-[var(--accent-mint)]"
                          : "border-[var(--border-hairline)] text-[var(--text-muted)]"
                      }`}
                    >
                      {isActive ? "Active" : "Not Enabled"}
                    </span>
                  </div>
                  <p className="mt-1 font-inter text-[13px] text-[var(--text-secondary)]">
                    {card.summary}
                  </p>
                </div>

                {card.key !== "core" ? (
                  <div className="flex flex-wrap gap-2">
                    <Button
                      variant={isActive ? "secondary" : "primary"}
                      disabled={busyPack === card.key}
                      onClick={() => toggleLocalPack(card.key)}
                    >
                      {isActive ? "Disable Pack" : "Enable Pack"}
                    </Button>
                    <Button
                      variant="secondary"
                      onClick={async () => {
                        const res = await frontendBillingAdapter.requestUpgrade(
                          card.key,
                        );
                        setGatewayMessage(res.message);
                      }}
                    >
                      Billing Info
                    </Button>
                  </div>
                ) : null}
              </div>

              {card.key === "trainer_pack" && trainerEnabled ? (
                <div className="pt-1">
                  <Link
                    href={"/trainer" as Route}
                    className="font-inter text-[13px] font-medium text-[var(--accent-mint)] hover:underline"
                  >
                    Open Trainer Workspace →
                  </Link>
                </div>
              ) : null}
              {card.key === "sport_pack" && sportEnabled ? (
                <div className="pt-1">
                  <Link
                    href="/dogs"
                    className="font-inter text-[13px] font-medium text-[var(--accent-mint)] hover:underline"
                  >
                    Open any Dog Profile &rarr; Sport Tab →
                  </Link>
                </div>
              ) : null}
            </Card>
          );
        })}
      </div>

      <Card padding="lg" className="space-y-3">
        <p className="font-barlow text-[18px] font-bold uppercase tracking-[0.04em]">
          Redeem Promotional or Beta Code
        </p>
        <div className="flex flex-wrap gap-2">
          <input
            type="text"
            aria-label="Redeem code"
            value={redeemInput}
            onChange={(e) => setRedeemInput(e.target.value.toUpperCase())}
            placeholder="Enter code (e.g. ULV-XXXXXX)"
            className="min-h-[44px] min-w-[200px] flex-1 rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 font-mono text-[14px] uppercase text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-mint)] focus:outline-none"
          />
          <Button
            type="button"
            variant="secondary"
            disabled={redeemBusy || !redeemInput.trim()}
            onClick={async () => {
              setRedeemBusy(true);
              try {
                const res = await redeemCodeForAccount({
                  accountId: accountCtx.account?.id ?? accountCtx.ownerUserId,
                  deviceId: accountCtx.deviceId,
                  codeInput: redeemInput,
                });
                if (res.ok) {
                  setRedeemInput("");
                  setGatewayMessage(
                    `Code ${res.code} redeemed! Enabled: ${res.grantedPacks.join(", ")}.`,
                  );
                } else {
                  setGatewayMessage(res.error);
                }
              } finally {
                setRedeemBusy(false);
              }
            }}
          >
            {redeemBusy ? "Applying..." : "Apply Code"}
          </Button>
        </div>
      </Card>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <Link href={APP_ROUTES.billingHistory}>
            <Button variant="secondary">Billing History</Button>
          </Link>
          <Link href={APP_ROUTES.moreHelpCentre}>
            <Button variant="secondary">Subscription Help</Button>
          </Link>
        </div>
        <Button
          variant="secondary"
          onClick={async () => {
            const res = await frontendBillingAdapter.requestRestorePurchases();
            setGatewayMessage(res.message);
          }}
        >
          Restore Purchases
        </Button>
      </div>
    </Container>
  );
}
