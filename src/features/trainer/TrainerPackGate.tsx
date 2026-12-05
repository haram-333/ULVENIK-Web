"use client";

import type { Route } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { hasTrainerPack } from "@/core/permissions/rbac";
import { useActiveAccountContext } from "@/core/repositories/account-repository";
import { Button } from "@/design-system/components/Button";
import { Container } from "@/design-system/components/Container";
import { EmptyState } from "@/design-system/components/EmptyState";

/**
 * Clean Pin SVG icon per Trainer Pack spec ("replace Star/Favourite with a clean line-style pin icon").
 */
export function PinIconSvg({
  pinned = false,
  size = 16,
  className = "",
}: {
  readonly pinned?: boolean;
  readonly size?: number;
  readonly className?: string;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill={pinned ? "currentColor" : "none"}
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path d="M12 17v5" />
      <path d="M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z" />
    </svg>
  );
}

/**
 * Subscription entitlement boundary for all Trainer Pack routes.
 */
export function TrainerPackGate({
  children,
}: {
  readonly children: ReactNode;
}) {
  const accountCtx = useActiveAccountContext();
  const enabled = hasTrainerPack(accountCtx.entitlements);

  if (accountCtx.account === undefined) {
    return null;
  }

  if (!enabled) {
    return (
      <Container preset="settings" className="py-10">
        <EmptyState
          icon="dogs"
          title="Trainer Pack Not Enabled"
          description="Enable Trainer Pack in Membership & Subscription to manage clients, client dogs, homework, private notes and client reports."
          action={
            <Link href={"/more/subscription" as Route}>
              <Button>Open Subscription &amp; Packs</Button>
            </Link>
          }
        />
      </Container>
    );
  }

  return <>{children}</>;
}
