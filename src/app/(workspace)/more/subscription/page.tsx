"use client";

import type { Route } from "next";
import Link from "next/link";
import { useEffect, useState } from "react";
import { isBackendAuthenticated, saveAuthEnvelope, ulvenikApi } from "@/core/api/ulvenik-api";
import {
  liveBillingAdapter,
  mapApiEntitlementsToPacks,
} from "@/core/billing/payment-adapter";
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
import { Button } from "@/design-system/components/Button";
import { Card } from "@/design-system/components/Card";
import { Container } from "@/design-system/components/Container";
import { UlvenikIcon } from "@/design-system/icons/UlvenikIcon";

const ADDITIONAL_PACKS: ReadonlyArray<{
  readonly key: PackEntitlement;
  readonly name: string;
  readonly priceLabel: string;
  readonly summary: string;
}> = [
  {
    key: "sport_pack",
    name: "Sport Pack",
    priceLabel: "+£4.99/mo",
    summary:
      "Dog-level Sport tab, user-created sports, multi-sport single session attribution, Sport Progress & Competitions.",
  },
  {
    key: "trainer_pack",
    name: "Trainer Pack",
    priceLabel: "+£12.99/mo",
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
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const backendAuthed = mounted && isBackendAuthenticated();
  const sportEnabled = hasSportPack(accountCtx.entitlements);
  const trainerEnabled = hasTrainerPack(accountCtx.entitlements);

  useEffect(() => {
    if (!isBackendAuthenticated()) return;
    let cancelled = false;
    ulvenikApi
      .getSubscriptionStatus()
      .then(async (status) => {
        if (cancelled) return;
        const rawEnts = Array.isArray(status.entitlements)
          ? status.entitlements.map((e) => String(e))
          : ["CORE"];
        saveAuthEnvelope({ entitlements: rawEnts });
        await updateLocalAccountPacks({
          accountId: accountCtx.account?.id ?? accountCtx.ownerUserId,
          deviceId: accountCtx.deviceId,
          activePacks: mapApiEntitlementsToPacks(rawEnts),
        });
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [accountCtx.account?.id, accountCtx.ownerUserId, accountCtx.deviceId]);

  const handlePackAction = async (pack: PackEntitlement) => {
    if (pack === "core") return;
    setBusyPack(pack);
    try {
      if (isBackendAuthenticated()) {
        const res = await liveBillingAdapter.requestUpgrade(pack);
        setGatewayMessage(res.message);
        return;
      }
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
            Subscription
          </h1>
        </div>
      </div>

      {gatewayMessage ? (
        <Card padding="md" className="border-[var(--accent-mint)]/50 bg-[var(--bg-section)]">
          <p className="font-inter text-[13px] text-[var(--text-primary)]">
            {gatewayMessage}
          </p>
        </Card>
      ) : null}

      {/* Core Membership */}
      <Card padding="lg" className="space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-barlow text-[22px] font-bold uppercase tracking-[0.03em]">
                Core Membership
              </h2>
              <span className="rounded-[6px] border border-[var(--accent-mint)] bg-[var(--accent-primary)]/18 px-2 py-0.5 font-inter text-[10px] font-semibold uppercase tracking-[0.06em] text-[var(--accent-mint)]">
                Active
              </span>
            </div>
            <p className="font-barlow text-[20px] font-bold text-[var(--text-primary)]">
              £7.99 / month
            </p>
            <p className="font-inter text-[12px] text-[var(--text-muted)]">
              Monthly subscription
            </p>
          </div>

          <Button
            variant="secondary"
            onClick={async () => {
              const res = await liveBillingAdapter.requestUpgrade("core");
              setGatewayMessage(res.message);
            }}
          >
            Manage Subscription
          </Button>
        </div>
      </Card>

      {/* Additional Packs */}
      <section className="space-y-3">
        <h2 className="px-1 font-barlow text-[15px] font-bold uppercase tracking-[0.1em] text-[var(--text-muted)]">
          Additional Packs
        </h2>
        <div className="space-y-4">
          {ADDITIONAL_PACKS.map((card) => {
            const isActive =
              card.key === "sport_pack" ? sportEnabled : trainerEnabled;
            return (
              <Card key={card.key} padding="lg" className="space-y-3">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-barlow text-[22px] font-bold uppercase tracking-[0.03em]">
                        {card.name}
                      </h3>
                      <span className="font-inter text-[13px] font-semibold text-[var(--text-secondary)]">
                        {card.priceLabel}
                      </span>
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

                  <Button
                    variant={isActive ? "secondary" : "primary"}
                    disabled={busyPack === card.key}
                    onClick={() => handlePackAction(card.key)}
                    className="w-full sm:w-auto"
                  >
                    {isActive
                      ? backendAuthed
                        ? "Active"
                        : "Disable Pack"
                      : backendAuthed
                        ? `Subscribe ${card.priceLabel}`
                        : "Enable Pack"}
                  </Button>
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
      </section>

      <Card padding="lg" className="space-y-3">
        <p className="font-barlow text-[18px] font-bold uppercase tracking-[0.04em]">
          Redeem Promotional or Beta Code
        </p>
        <div className="flex flex-wrap gap-2">
          <input
            id="redeem-code-input"
            name="redeemCode"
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
                if (isBackendAuthenticated()) {
                  const res = await liveBillingAdapter.redeemPromoCode(redeemInput);
                  if (res.accepted) {
                    setRedeemInput("");
                    const status = await ulvenikApi.getSubscriptionStatus();
                    const rawEnts = Array.isArray(status.entitlements)
                      ? status.entitlements.map((e) => String(e))
                      : ["CORE"];
                    await updateLocalAccountPacks({
                      accountId: accountCtx.account?.id ?? accountCtx.ownerUserId,
                      deviceId: accountCtx.deviceId,
                      activePacks: mapApiEntitlementsToPacks(rawEnts),
                    });
                  }
                  setGatewayMessage(res.message);
                  return;
                }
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
        <Link href={APP_ROUTES.moreContactSupport}>
          <Button variant="secondary">Subscription Support</Button>
        </Link>
        <Button
          variant="secondary"
          onClick={async () => {
            const res = await liveBillingAdapter.requestRestorePurchases();
            if (res.grantedPacks) {
              await updateLocalAccountPacks({
                accountId: accountCtx.account?.id ?? accountCtx.ownerUserId,
                deviceId: accountCtx.deviceId,
                activePacks: [...res.grantedPacks],
              });
            }
            setGatewayMessage(res.message);
          }}
        >
          Restore Purchases
        </Button>
      </div>
    </Container>
  );
}
