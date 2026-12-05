"use client";

import type { ReactNode } from "react";

export interface AuthProviderButtonsProps {
  onAppleClick?: () => void;
  onGoogleClick?: () => void;
  disabled?: boolean;
  dividerLabel?: string;
}

export function AppleBrandSvg() {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      width="18"
      height="18"
      fill="currentColor"
      aria-hidden="true"
      className="shrink-0"
    >
      <path d="M16.365 1.43c0 1.14-.493 2.27-1.177 3.08-.744.9-1.99 1.57-2.987 1.57-.12 0-.23-.02-.3-.03-.01-.06-.04-.22-.04-.39 0-1.15.572-2.27 1.206-2.98.804-.94 2.142-1.64 3.248-1.68.03.13.05.28.05.43zm4.565 15.71c-.03.07-.463 1.58-1.518 3.12-.945 1.34-1.94 2.71-3.43 2.71-1.517 0-1.9-.88-3.63-.88-1.698 0-2.302.91-3.67.91-1.377 0-2.332-1.26-3.428-2.8-1.287-1.82-2.323-4.63-2.323-7.28 0-4.28 2.797-6.55 5.552-6.55 1.448 0 2.675.95 3.6.95.865 0 2.222-1.01 3.902-1.01.613 0 2.886.06 4.374 2.19-.13.09-2.383 1.37-2.383 4.19 0 3.26 2.854 4.42 2.955 4.45z" />
    </svg>
  );
}

export function GoogleBrandSvg() {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      width="18"
      height="18"
      aria-hidden="true"
      className="shrink-0"
    >
      <path
        fill="#4285F4"
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
      />
      <path
        fill="#34A853"
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
      />
      <path
        fill="#FBBC05"
        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
      />
      <path
        fill="#EA4335"
        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
      />
    </svg>
  );
}

/**
 * Equal-sized Continue with Apple & Continue with Google buttons matching PDF specs.
 */
export function AuthProviderButtons({
  onAppleClick,
  onGoogleClick,
  disabled = false,
  dividerLabel = "or",
}: AuthProviderButtonsProps): ReactNode {
  return (
    <div className="w-full">
      <div className="my-6 flex w-full items-center gap-4">
        <div className="h-[1px] flex-1 bg-[var(--border-hairline)]" />
        <span className="font-inter text-[12px] text-[var(--text-muted)]">
          {dividerLabel}
        </span>
        <div className="h-[1px] flex-1 bg-[var(--border-hairline)]" />
      </div>

      <div className="grid w-full grid-cols-1 gap-3.5 sm:grid-cols-2">
        <button
          type="button"
          disabled={disabled}
          onClick={onAppleClick}
          className="inline-flex min-h-[50px] w-full items-center justify-center gap-3 whitespace-nowrap rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-section)] px-5 py-3 font-inter text-[14px] font-medium text-[var(--text-primary)] transition-all duration-200 hover:border-[var(--accent-moss)] hover:bg-[var(--bg-elevated)] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-55 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-mint)]"
        >
          <AppleBrandSvg />
          <span>Continue with Apple</span>
        </button>

        <button
          type="button"
          disabled={disabled}
          onClick={onGoogleClick}
          className="inline-flex min-h-[50px] w-full items-center justify-center gap-3 whitespace-nowrap rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-section)] px-5 py-3 font-inter text-[14px] font-medium text-[var(--text-primary)] transition-all duration-200 hover:border-[var(--accent-moss)] hover:bg-[var(--bg-elevated)] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-55 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-mint)]"
        >
          <GoogleBrandSvg />
          <span>Continue with Google</span>
        </button>
      </div>
    </div>
  );
}
