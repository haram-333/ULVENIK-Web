"use client";

import { useState } from "react";
import { evaluatePasswordRules } from "@/core/domain/auth";
import { UlvenikIcon } from "@/design-system/icons/UlvenikIcon";
import { AnimatedText } from "@/design-system/motion/MotionPrimitives";

export interface PasswordInputProps {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  autoComplete?: string;
  error?: string;
  showStrength?: boolean;
  disabled?: boolean;
}

const STRENGTH_BAR_CLASSES: Record<number, string> = {
  1: "bg-[#8B3A3A]",
  2: "bg-[#9B6B3D]",
  3: "bg-[#B8920A]",
  4: "bg-[#4A9278]",
  5: "bg-[#2F5D50]",
};

/**
 * Masked password input with explicit show/hide toggle + optional 5-requirement checklist
 * and 5-segment strength meter (Create Account & Create New Password PDFs).
 */
export function PasswordField({
  id,
  label,
  value,
  onChange,
  placeholder = "Enter password",
  autoComplete = "current-password",
  error,
  showStrength = false,
  disabled = false,
}: PasswordInputProps) {
  const [visible, setVisible] = useState(false);
  const report = showStrength ? evaluatePasswordRules(value) : null;

  return (
    <div className="space-y-2">
      <label
        htmlFor={id}
        className="block font-inter text-[13px] font-medium text-[var(--text-secondary)]"
      >
        {label}
      </label>

      <div className="relative flex items-center">
        <input
          id={id}
          type={visible ? "text" : "password"}
          value={value}
          disabled={disabled}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          autoComplete={autoComplete}
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          className="min-h-[48px] w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] py-2.5 pe-16 ps-4 font-inter text-[16px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-mint)] focus:outline-none disabled:opacity-60 md:text-[14px]"
        />
        <button
          type="button"
          onClick={() => setVisible((prev) => !prev)}
          aria-label={visible ? `Hide ${label}` : `Show ${label}`}
          className="absolute end-2 inline-flex min-h-[34px] items-center rounded-[8px] px-2.5 font-inter text-[12px] font-medium text-[var(--text-secondary)] transition-all duration-150 hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)] active:scale-[0.95]"
        >
          <AnimatedText transitionKey={visible ? "hide" : "show"}>
            {visible ? "Hide" : "Show"}
          </AnimatedText>
        </button>
      </div>

      {error ? (
        <p key={error} className="ulv-reveal-down font-inter text-[12px] text-[var(--danger-text)]">
          {error}
        </p>
      ) : null}

      {report ? (
        <div className="space-y-2.5 pt-1">
          <div className="flex items-center justify-between gap-2">
            <div
              className="grid flex-1 grid-cols-5 gap-1.5"
              aria-label={`Password strength: ${report.label}`}
            >
              {[1, 2, 3, 4, 5].map((segment) => {
                const active = value.length > 0 && segment <= report.passedCount;
                return (
                  <div
                    key={segment}
                    className={`h-1.5 rounded-full transition-all duration-250 ease-out ${
                      active
                        ? STRENGTH_BAR_CLASSES[report.passedCount]
                        : "bg-[var(--border-hairline)]"
                    }`}
                  />
                );
              })}
            </div>
            <AnimatedText
              transitionKey={value.length > 0 ? report.label : "Strength"}
              className="font-inter text-[11px] font-medium text-[var(--text-secondary)]"
            >
              {value.length > 0 ? report.label : "Strength"}
            </AnimatedText>
          </div>

          <ul className="grid grid-cols-1 gap-1 sm:grid-cols-2">
            {[
              { ok: report.minLength, text: "Minimum 8 characters" },
              { ok: report.hasUppercase, text: "One uppercase letter" },
              { ok: report.hasLowercase, text: "One lowercase letter" },
              { ok: report.hasNumber, text: "One number" },
              { ok: report.hasSpecialChar, text: "One special character" },
            ].map((req) => (
              <li
                key={req.text}
                className={`flex items-center gap-1.5 font-inter text-[11px] transition-colors duration-200 ${
                  req.ok ? "text-[var(--accent-mint)]" : "text-[var(--text-muted)]"
                }`}
              >
                <span className={req.ok ? "ulv-scale-confirm inline-flex" : "inline-flex"}>
                  <UlvenikIcon
                    name={req.ok ? "completed" : "add"}
                    size={13}
                    className={req.ok ? "" : "opacity-45"}
                  />
                </span>
                <span>{req.text}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
