"use client";

import { useState } from "react";
import { useActiveAccountContext } from "@/core/repositories/account-repository";
import { elevateLocalOperatorAdminAccess } from "@/core/repositories/admin-repository";
import {
  canAccessAdminPortal,
  type PlatformRole,
} from "@/core/permissions/rbac";
import { canMutatePrivilegedAdminControls } from "@/core/domain/admin";
import { Button } from "@/design-system/components/Button";
import { Card } from "@/design-system/components/Card";

export function useAdminActorContext(): {
  readonly actorId: string;
  readonly deviceId: string;
  readonly role: PlatformRole;
  readonly hasPortalAccess: boolean;
  readonly canMutatePrivileged: boolean;
  readonly dateFmt: "DD/MM/YYYY" | "MM/DD/YYYY" | "YYYY-MM-DD";
  readonly tz: string;
} {
  const accountCtx = useActiveAccountContext();
  const role: PlatformRole = accountCtx.account?.role ?? "user";
  return {
    actorId: accountCtx.ownerUserId,
    deviceId: accountCtx.deviceId,
    role,
    hasPortalAccess: canAccessAdminPortal(role),
    canMutatePrivileged: canMutatePrivilegedAdminControls(role),
    dateFmt: accountCtx.account?.regional.dateFormat ?? "DD/MM/YYYY",
    tz: accountCtx.account?.regional.timeZoneIana || "UTC",
  };
}

/**
 * RBAC Guard Card displayed whenever the active session lacks Moderator or
 * Administrator privileges. Allows explicit audited elevation for local operator verification.
 */
export function AdminRbacBanner() {
  const { actorId, deviceId, role, hasPortalAccess } = useAdminActorContext();
  const [busy, setBusy] = useState(false);

  if (hasPortalAccess) return null;

  return (
    <Card
      padding="md"
      className="border-[var(--status-warning)]/60 bg-[var(--bg-section)]"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1">
          <p className="font-barlow text-[15px] font-bold uppercase tracking-[0.06em] text-[var(--status-warning)]">
            RBAC Guard · Restricted ({role})
          </p>
          <p className="font-inter text-[12px] leading-[1.5] text-[var(--text-secondary)]">
            Administrative mutations require an Administrator or Moderator role. Activate Local Operator Mode to test triage, pack overrides, flags, and audit logging.
          </p>
        </div>
        <Button
          type="button"
          disabled={busy}
          className="min-h-[38px] px-4 py-1.5 text-[12px]"
          onClick={async () => {
            setBusy(true);
            try {
              await elevateLocalOperatorAdminAccess({
                accountId: actorId,
                deviceId,
                role: "administrator",
              });
            } finally {
              setBusy(false);
            }
          }}
        >
          {busy ? "Activating..." : "Activate Administrator Mode"}
        </Button>
      </div>
    </Card>
  );
}
