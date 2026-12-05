import Image from "next/image";

export type BrandLogoVariant =
  | "mountain_svg"
  | "horizontal"
  | "stack"
  | "full"
  | "wordmark"
  | "no_slogan"
  | "app_logo";

export interface BrandLogoProps {
  variant?: BrandLogoVariant;
  tone?: "light" | "dark" | "auto";
  width?: number;
  height?: number;
  className?: string;
  priority?: boolean;
  alt?: string;
}

/**
 * Renders official Ulvenik brand imagery from public/brand/.
 * Never uses stretched placeholders; preserves exact aspect ratio with object-contain.
 */
export function BrandLogo({
  variant = "mountain_svg",
  tone = "light",
  width = 93,
  height = 42,
  className = "",
  priority = false,
  alt = "ULVENIK",
}: BrandLogoProps) {
  if (variant === "mountain_svg") {
    return (
      <Image
        src="/brand/white_mountain_only.svg"
        alt={alt}
        width={width}
        height={height}
        priority={priority}
        loading={priority ? undefined : "eager"}
        className={`object-contain ${
          tone === "dark"
            ? "invert"
            : tone === "auto"
              ? "theme-auto-logo"
              : ""
        } ${className}`}
      />
    );
  }

  const assetMap: Record<Exclude<BrandLogoVariant, "mountain_svg">, { darkBg: string; lightBg: string }> = {
    horizontal: {
      darkBg: "/brand/white_horizontal.png",
      lightBg: "/brand/black_horizontal.png",
    },
    stack: {
      darkBg: "/brand/white_stack.png",
      lightBg: "/brand/black_stack.png",
    },
    full: {
      darkBg: "/brand/logo_full.png",
      lightBg: "/brand/logo_full_dark.png",
    },
    wordmark: {
      darkBg: "/brand/logo_wordmark.png",
      lightBg: "/brand/logo_wordmark_dark.png",
    },
    no_slogan: {
      darkBg: "/brand/white_no_slogan.png",
      lightBg: "/brand/black_no_slogan.png",
    },
    app_logo: {
      darkBg: "/brand/white_app_logo.png",
      lightBg: "/brand/black_app_logo.png",
    },
  };

  const entry = assetMap[variant];
  if (tone === "auto") {
    return (
      <>
        <Image
          src={entry.darkBg}
          alt={alt}
          width={width}
          height={height}
          priority={priority}
          loading={priority ? undefined : "eager"}
          className={`hidden dark-logo-only object-contain ${className}`}
        />
        <Image
          src={entry.lightBg}
          alt={alt}
          width={width}
          height={height}
          priority={priority}
          loading={priority ? undefined : "eager"}
          className={`hidden light-logo-only object-contain ${className}`}
        />
      </>
    );
  }

  const src = tone === "dark" ? entry.lightBg : entry.darkBg;
  return (
    <Image
      src={src}
      alt={alt}
      width={width}
      height={height}
      priority={priority}
      loading={priority ? undefined : "eager"}
      className={`object-contain ${className}`}
    />
  );
}
