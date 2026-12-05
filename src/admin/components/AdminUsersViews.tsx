"use client";

import { useLiveQuery } from "dexie-react-hooks";
import type { Route } from "next";
import Link from "next/link";
import { useMemo, useState, type FormEvent } from "react";
import { ADMIN_ROUTES } from "@/core/config/routes";
import { getUlvenikDb } from "@/core/db/dexie-db";
import type { RedeemCodeTargetPack } from "@/core/db/schema";
import { formatRegionalDate } from "@/core/domain/datetime";
import {
  matchesAdminUserQuery,
  redactAccountForAdmin,
} from "@/core/domain/admin";
import type {
  EntitlementState,
  PackEntitlement,
  PlatformRole,
} from "@/core/permissions/rbac";
import {
  adminSetAccountSuspension,
  adminUpdateAccountEntitlements,
  createAdminRedeemCode,
  setAccountPlatformRole,
  toggleAdminRedeemCodeActive,
  useAdminRedactedUsers,
} from "@/core/repositories/admin-repository";
import { Button } from "@/design-system/components/Button";
import { Card } from "@/design-system/components/Card";
import { Container } from "@/design-system/components/Container";
import { EmptyState } from "@/design-system/components/EmptyState";
import { ResponsiveModalOrSheet } from "@/design-system/components/ResponsiveModalOrSheet";
import { SectionHeader } from "@/design-system/components/SectionHeader";
import { UlvenikIcon } from "@/design-system/icons/UlvenikIcon";
import { AdminRbacBanner, useAdminActorContext } from "./AdminAccessBar";

export function AdminUsersDirectoryView() {
  const { actorId, canMutatePrivileged, dateFmt, tz } = useAdminActorContext();
  const users = useAdminRedactedUsers();
  const [tab, setTab] = useState<"users" | "codes">("users");
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<string>("all");

  // Redeem code generator state
  const [codePack, setCodePack] = useState<RedeemCodeTargetPack>("sport_pack");
  const [customCode, setCustomCode] = useState("");
  const [maxRedemptions, setMaxRedemptions] = useState(5);
  const [codeNotes, setCodeNotes] = useState("");
  const [codeBusy, setCodeBusy] = useState(false);
  const [codeNotice, setCodeNotice] = useState<string | null>(null);
  const [codeError, setCodeError] = useState<string | null>(null);

  const redeemCodes = useLiveQuery(async () => {
    const db = getUlvenikDb();
    const list = await db.redeemCodes.orderBy("createdAtIso").reverse().toArray();
    return list;
  }, []);

  const filteredUsers = useMemo(() => {
    return (users ?? []).filter((u) => {
      if (!matchesAdminUserQuery(u, search)) return false;
      if (roleFilter !== "all" && u.role !== roleFilter) return false;
      if (statusFilter === "suspended" && u.accountStatus !== "suspended") {
        return false;
      }
      if (
        statusFilter !== "all" &&
        statusFilter !== "suspended" &&
        u.subscriptionStatus !== statusFilter
      ) {
        return false;
      }
      return true;
    });
  }, [users, search, roleFilter, statusFilter]);

  const handleCreateCode = async (e: FormEvent) => {
    e.preventDefault();
    if (!canMutatePrivileged) return;
    setCodeBusy(true);
    setCodeError(null);
    setCodeNotice(null);
    try {
      const created = await createAdminRedeemCode({
        actorAdminId: actorId,
        pack: codePack,
        maxRedemptions,
        customCode: customCode || null,
        notes: codeNotes || null,
      });
      setCustomCode("");
      setCodeNotes("");
      setCodeNotice(`Created redeem code ${created.code} (${created.pack}).`);
    } catch (err) {
      setCodeError(err instanceof Error ? err.message : "Could not create redeem code.");
    } finally {
      setCodeBusy(false);
    }
  };

  return (
    <Container preset="admin" className="space-y-6 pb-12">
      <AdminRbacBanner />

      <SectionHeader
        eyebrow="Admin • Accounts & Grants"
        title="Users & Pack Entitlements"
        subtitle="Strict PII separation: passwords, setup keys, and private client notes are never displayed."
      />

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setTab("users")}
          className={`min-h-[38px] rounded-[10px] border px-4 font-inter text-[13px] font-medium ${
            tab === "users"
              ? "border-[var(--accent-mint)] bg-[var(--accent-primary)] text-[var(--text-on-accent)]"
              : "border-[var(--border-hairline)] bg-[var(--bg-section)] text-[var(--text-secondary)]"
          }`}
        >
          Accounts ({users?.length ?? 0})
        </button>
        <button
          type="button"
          onClick={() => setTab("codes")}
          className={`min-h-[38px] rounded-[10px] border px-4 font-inter text-[13px] font-medium ${
            tab === "codes"
              ? "border-[var(--accent-mint)] bg-[var(--accent-primary)] text-[var(--text-on-accent)]"
              : "border-[var(--border-hairline)] bg-[var(--bg-section)] text-[var(--text-secondary)]"
          }`}
        >
          Redeem Codes ({redeemCodes?.length ?? 0})
        </button>
      </div>

      {tab === "users" ? (
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-2.5 md:grid-cols-4">
            <input
              type="search"
              aria-label="Search accounts"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, email, or UUID..."
              className="min-h-[42px] rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-section)] px-3.5 font-inter text-[14px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-mint)] focus:outline-none md:col-span-2"
            />
            <select
              aria-label="Filter by role"
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value)}
              className="min-h-[42px] rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-section)] px-3 font-inter text-[13px]"
            >
              <option value="all">All Roles</option>
              <option value="user">User</option>
              <option value="beta_tester">Beta Tester</option>
              <option value="moderator">Moderator</option>
              <option value="administrator">Administrator</option>
            </select>
            <select
              aria-label="Filter by status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="min-h-[42px] rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-section)] px-3 font-inter text-[13px]"
            >
              <option value="all">All Statuses</option>
              <option value="active">Billing Active</option>
              <option value="free_trial">Free Trial</option>
              <option value="cancelled_grace">Cancelled Grace</option>
              <option value="payment_issue">Payment Issue</option>
              <option value="expired">Expired</option>
              <option value="suspended">Suspended Accounts</option>
            </select>
          </div>

          {filteredUsers.length === 0 ? (
            <EmptyState
              icon="dogs"
              title="No matching accounts"
              description="Accounts created locally or registered on this device appear here automatically without hardcoded demo profiles."
            />
          ) : (
            <div className="space-y-2.5">
              {filteredUsers.map((u) => (
                <Link
                  key={u.id}
                  href={`${ADMIN_ROUTES.users}/${u.id}` as Route}
                  className="block"
                >
                  <Card
                    interactive
                    padding="md"
                    className="flex flex-wrap items-center justify-between gap-3"
                  >
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="font-barlow text-[19px] font-bold uppercase tracking-[0.02em]">
                          {u.displayName}
                        </p>
                        <span className="rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-2 py-0.5 font-inter text-[10px] font-semibold uppercase tracking-[0.06em] text-[var(--accent-mint)]">
                          {u.role}
                        </span>
                        {u.accountStatus === "suspended" ? (
                          <span className="rounded-[6px] border border-[var(--status-danger)]/60 bg-[var(--status-danger)]/10 px-2 py-0.5 font-inter text-[10px] font-semibold uppercase text-[var(--status-danger)]">
                            Suspended
                          </span>
                        ) : null}
                      </div>
                      <p className="font-inter text-[12px] text-[var(--text-secondary)]">
                        {u.email} · ID: <span className="font-mono">{u.id}</span>
                      </p>
                      <p className="font-inter text-[11px] text-[var(--text-muted)]">
                        Packs: {u.activePacks.join(", ")} · Billing: {u.subscriptionStatus} · 2FA: {u.twoFactorEnabled ? "Enabled" : "Off"} · Updated {formatRegionalDate(u.updatedAt, dateFmt, tz)}
                      </p>
                    </div>
                    <UlvenikIcon
                      action="action.details"
                      size={16}
                      className="shrink-0 text-[var(--text-muted)]"
                    />
                  </Card>
                </Link>
              ))}
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-5">
          <Card padding="lg" className="space-y-4">
            <h2 className="font-barlow text-[20px] font-bold uppercase tracking-[0.04em]">
              Generate Redeem Code
            </h2>
            {codeNotice ? (
              <p className="font-inter text-[13px] text-[var(--accent-mint)]">
                {codeNotice}
              </p>
            ) : null}
            {codeError ? (
              <p className="font-inter text-[13px] text-[var(--status-danger)]">
                {codeError}
              </p>
            ) : null}

            <form onSubmit={handleCreateCode} className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label
                  htmlFor="redeem-pack"
                  className="mb-1 block font-inter text-[12px] text-[var(--text-secondary)]"
                >
                  Pack Grant
                </label>
                <select
                  id="redeem-pack"
                  value={codePack}
                  onChange={(e) => setCodePack(e.target.value as RedeemCodeTargetPack)}
                  className="min-h-[42px] w-full rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 font-inter text-[13px]"
                >
                  <option value="sport_pack">Sport Pack</option>
                  <option value="trainer_pack">Trainer Pack</option>
                  <option value="all_packs">Sport + Trainer Packs</option>
                </select>
              </div>
              <div>
                <label
                  htmlFor="redeem-custom"
                  className="mb-1 block font-inter text-[12px] text-[var(--text-secondary)]"
                >
                  Custom Code (Optional)
                </label>
                <input
                  id="redeem-custom"
                  type="text"
                  value={customCode}
                  onChange={(e) => setCustomCode(e.target.value)}
                  placeholder="Auto-generated if blank"
                  className="min-h-[42px] w-full rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 font-mono text-[13px] uppercase"
                />
              </div>
              <div>
                <label
                  htmlFor="redeem-limit"
                  className="mb-1 block font-inter text-[12px] text-[var(--text-secondary)]"
                >
                  Max Redemptions
                </label>
                <input
                  id="redeem-limit"
                  type="number"
                  min={1}
                  max={10000}
                  value={maxRedemptions}
                  onChange={(e) => setMaxRedemptions(Number(e.target.value) || 1)}
                  className="min-h-[42px] w-full rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 font-inter text-[13px]"
                />
              </div>
              <div className="sm:col-span-2">
                <input
                  type="text"
                  aria-label="Campaign notes"
                  value={codeNotes}
                  onChange={(e) => setCodeNotes(e.target.value)}
                  placeholder="Optional internal note (e.g. Beta handler invite)..."
                  className="min-h-[42px] w-full rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 font-inter text-[13px]"
                />
              </div>
              <Button
                type="submit"
                disabled={!canMutatePrivileged || codeBusy}
              >
                {codeBusy ? "Creating..." : "Create Code"}
              </Button>
            </form>
          </Card>

          {!redeemCodes || redeemCodes.length === 0 ? (
            <EmptyState
              icon="goals"
              title="No redeem codes issued yet"
              description="Generate a promotional or beta code above; users can apply it on Subscription settings."
            />
          ) : (
            <div className="space-y-2.5">
              {redeemCodes.map((c) => (
                <Card
                  key={c.id}
                  padding="md"
                  className="flex flex-wrap items-center justify-between gap-3"
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-[15px] font-bold text-[var(--accent-mint)]">
                        {c.code}
                      </span>
                      <span className="rounded-[6px] border border-[var(--border-hairline)] px-2 py-0.5 font-inter text-[10px] font-semibold uppercase">
                        {c.pack}
                      </span>
                      <span className="font-inter text-[12px] text-[var(--text-secondary)]">
                        {c.redemptionCount} / {c.maxRedemptions} redeemed
                      </span>
                    </div>
                    {c.notes ? (
                      <p className="mt-0.5 font-inter text-[12px] text-[var(--text-muted)]">
                        {c.notes}
                      </p>
                    ) : null}
                  </div>
                  <Button
                    type="button"
                    variant={c.isActive ? "secondary" : "primary"}
                    disabled={!canMutatePrivileged}
                    className="min-h-[36px] px-3.5 py-1 text-[12px]"
                    onClick={() =>
                      toggleAdminRedeemCodeActive({
                        actorAdminId: actorId,
                        codeId: c.id,
                        isActive: !c.isActive,
                      })
                    }
                  >
                    {c.isActive ? "Disable Code" : "Enable Code"}
                  </Button>
                </Card>
              ))}
            </div>
          )}
        </div>
      )}
    </Container>
  );
}

export function AdminUserDetailsView({ userId }: { readonly userId: string }) {
  const { actorId, deviceId, canMutatePrivileged, dateFmt, tz } =
    useAdminActorContext();
  const [suspendOpen, setSuspendOpen] = useState(false);
  const [suspendReason, setSuspendReason] = useState("");
  const [notice, setNotice] = useState<string | null>(null);

  const data = useLiveQuery(async () => {
    const db = getUlvenikDb();
    const [rawAccount, logs] = await Promise.all([
      db.accounts.get(userId),
      db.auditLogs.where("targetId").equals(userId).reverse().sortBy("timestamp"),
    ]);
    return {
      user: rawAccount && !rawAccount.isDeleted ? redactAccountForAdmin(rawAccount) : null,
      logs,
    };
  }, [userId]);

  const user = data?.user;

  if (data && !user) {
    return (
      <Container preset="admin" className="space-y-6 pb-12">
        <Link
          href={ADMIN_ROUTES.users}
          className="inline-flex items-center gap-2 font-inter text-[13px] text-[var(--accent-mint)] hover:underline"
        >
          &larr; Back to Users Directory
        </Link>
        <EmptyState
          icon="dogs"
          title="Account not found"
          description="No active account exists for this identifier."
        />
      </Container>
    );
  }

  return (
    <Container preset="admin" className="space-y-6 pb-12">
      <AdminRbacBanner />

      <div className="flex items-center gap-3">
        <Link
          href={ADMIN_ROUTES.users}
          aria-label="Back to Users"
          className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-section)]"
        >
          <UlvenikIcon action="action.back" size={18} />
        </Link>
        <div>
          <p className="font-inter text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--accent-mint)]">
            Redacted Account Record
          </p>
          <h1 className="font-barlow text-[28px] font-extrabold uppercase leading-none">
            {user?.displayName ?? "Loading..."}
          </h1>
        </div>
      </div>

      {notice ? (
        <Card padding="md" className="border-[var(--accent-mint)]/50">
          <p className="font-inter text-[13px] text-[var(--accent-mint)]">
            {notice}
          </p>
        </Card>
      ) : null}

      {user ? (
        <>
          <Card padding="lg" className="space-y-3">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <div>
                <p className="font-inter text-[11px] uppercase text-[var(--text-muted)]">
                  Account ID
                </p>
                <p className="font-mono text-[13px]">{user.id}</p>
              </div>
              <div>
                <p className="font-inter text-[11px] uppercase text-[var(--text-muted)]">
                  Email &amp; Security
                </p>
                <p className="font-inter text-[13px]">
                  {user.email} · {user.emailVerified ? "Verified" : "Unverified"} · 2FA {user.twoFactorEnabled ? "On" : "Off"}
                </p>
              </div>
              <div>
                <p className="font-inter text-[11px] uppercase text-[var(--text-muted)]">
                  Status
                </p>
                <p className="font-inter text-[13px] font-semibold uppercase">
                  {user.accountStatus}
                </p>
              </div>
            </div>
            <p className="font-inter text-[11px] text-[var(--text-muted)]">
              Privacy Guarantee: Passwords, 2FA secrets, and private client training notes are excluded by redactAccountForAdmin().
            </p>
          </Card>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {/* Role Control */}
            <Card padding="lg" className="space-y-3">
              <h2 className="font-barlow text-[20px] font-bold uppercase">
                Platform Role
              </h2>
              <div className="grid grid-cols-2 gap-2">
                {(["user", "beta_tester", "moderator", "administrator"] as PlatformRole[]).map(
                  (roleOption) => (
                    <Button
                      key={roleOption}
                      type="button"
                      disabled={!canMutatePrivileged}
                      variant={user.role === roleOption ? "primary" : "secondary"}
                      className="min-h-[40px] px-3 py-1.5 text-[12px]"
                      onClick={async () => {
                        await setAccountPlatformRole({
                          actorAdminId: actorId,
                          targetAccountId: user.id,
                          deviceId,
                          nextRole: roleOption,
                        });
                        setNotice(`Role updated to ${roleOption}.`);
                      }}
                    >
                      {roleOption}
                    </Button>
                  ),
                )}
              </div>
            </Card>

            {/* Entitlements Override */}
            <Card padding="lg" className="space-y-3">
              <h2 className="font-barlow text-[20px] font-bold uppercase">
                Pack Entitlements
              </h2>
              <div className="flex flex-wrap gap-2">
                {(["sport_pack", "trainer_pack"] as PackEntitlement[]).map((pack) => {
                  const enabled = user.activePacks.includes(pack);
                  return (
                    <Button
                      key={pack}
                      type="button"
                      disabled={!canMutatePrivileged}
                      variant={enabled ? "primary" : "secondary"}
                      className="min-h-[40px] px-3.5 py-1.5 text-[12px]"
                      onClick={async () => {
                        const next = new Set(user.activePacks);
                        if (enabled) next.delete(pack);
                        else next.add(pack);
                        await adminUpdateAccountEntitlements({
                          actorAdminId: actorId,
                          targetAccountId: user.id,
                          deviceId,
                          activePacks: [...next],
                          subscriptionStatus: user.subscriptionStatus,
                        });
                        setNotice(`Entitlement "${pack}" ${enabled ? "removed" : "granted"}.`);
                      }}
                    >
                      {enabled ? `✓ ${pack}` : `+ Grant ${pack}`}
                    </Button>
                  );
                })}
              </div>

              <div className="pt-1">
                <label
                  htmlFor="admin-sub-status"
                  className="mb-1 block font-inter text-[12px] text-[var(--text-secondary)]"
                >
                  Subscription Lifecycle
                </label>
                <select
                  id="admin-sub-status"
                  disabled={!canMutatePrivileged}
                  value={user.subscriptionStatus}
                  onChange={async (e) => {
                    await adminUpdateAccountEntitlements({
                      actorAdminId: actorId,
                      targetAccountId: user.id,
                      deviceId,
                      activePacks: user.activePacks,
                      subscriptionStatus: e.target
                        .value as EntitlementState["subscriptionStatus"],
                    });
                    setNotice("Subscription status updated.");
                  }}
                  className="min-h-[40px] w-full rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 font-inter text-[13px]"
                >
                  <option value="active">active</option>
                  <option value="free_trial">free_trial</option>
                  <option value="cancelled_grace">cancelled_grace</option>
                  <option value="payment_issue">payment_issue</option>
                  <option value="expired">expired</option>
                </select>
              </div>
            </Card>
          </div>

          {/* Account Suspension Control */}
          <Card padding="lg" className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-barlow text-[18px] font-bold uppercase">
                Account Standing
              </h2>
              <p className="font-inter text-[12px] text-[var(--text-secondary)]">
                {user.accountStatus === "suspended"
                  ? `Suspended: ${user.suspensionReason ?? "Administrative hold"}`
                  : "Account is active cleanly."}
              </p>
            </div>
            {user.accountStatus === "suspended" ? (
              <Button
                type="button"
                disabled={!canMutatePrivileged}
                onClick={async () => {
                  await adminSetAccountSuspension({
                    actorAdminId: actorId,
                    targetAccountId: user.id,
                    deviceId,
                    suspended: false,
                  });
                  setNotice("Account reactivated.");
                }}
              >
                Reactivate Account
              </Button>
            ) : (
              <Button
                type="button"
                variant="danger"
                disabled={!canMutatePrivileged}
                onClick={() => setSuspendOpen(true)}
              >
                Suspend Account
              </Button>
            )}
          </Card>

          {/* Target Account Audit Events */}
          <Card padding="lg" className="space-y-3">
            <h2 className="font-barlow text-[18px] font-bold uppercase">
              Target Audit History
            </h2>
            {!data?.logs || data.logs.length === 0 ? (
              <p className="font-inter text-[13px] text-[var(--text-muted)]">
                No administrative audit events targeting this account yet.
              </p>
            ) : (
              <div className="divide-y divide-[var(--border-hairline)]">
                {data.logs.map((entry) => (
                  <div key={entry.id} className="py-2">
                    <div className="flex justify-between gap-2 text-[12px]">
                      <span className="font-mono text-[var(--accent-mint)]">
                        {entry.actionType}
                      </span>
                      <span className="text-[var(--text-muted)]">
                        {formatRegionalDate(entry.timestamp, dateFmt, tz)}
                      </span>
                    </div>
                    <p className="font-inter text-[13px]">{entry.metadataSummary}</p>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </>
      ) : null}

      <ResponsiveModalOrSheet
        open={suspendOpen}
        onClose={() => setSuspendOpen(false)}
        title="Suspend Account?"
      >
        <div className="space-y-4">
          <p className="font-inter text-[13px] text-[var(--text-secondary)]">
            Record an audit reason before suspending {user?.displayName}.
          </p>
          <input
            type="text"
            value={suspendReason}
            onChange={(e) => setSuspendReason(e.target.value)}
            placeholder="Reason for suspension..."
            className="min-h-[42px] w-full rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 font-inter text-[14px]"
          />
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setSuspendOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              onClick={async () => {
                if (!user) return;
                await adminSetAccountSuspension({
                  actorAdminId: actorId,
                  targetAccountId: user.id,
                  deviceId,
                  suspended: true,
                  reason: suspendReason,
                });
                setSuspendOpen(false);
                setSuspendReason("");
                setNotice("Account suspended.");
              }}
            >
              Confirm Suspension
            </Button>
          </div>
        </div>
      </ResponsiveModalOrSheet>
    </Container>
  );
}
