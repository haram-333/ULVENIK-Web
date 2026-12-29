"use client";

import Image from "next/image";
import { useMediaObjectUrl } from "@/core/repositories/media-repository";
import { UlvenikIcon } from "@/design-system/icons/UlvenikIcon";

export interface DogPhotoProps {
  mediaId?: string | null;
  alt: string;
  shape?: "square" | "wide";
  className?: string;
  objectPositionClass?: string;
  iconSize?: number;
}

/**
 * Renders persisted cropped dog photos without aspect-ratio stretching or decorative placeholders.
 * Shows the official Ulvenik paw icon (`dogs`) inside a clean muted container when no photo exists.
 */
export function DogPhoto({
  mediaId,
  alt,
  shape = "square",
  className = "",
  objectPositionClass = "object-center",
  iconSize = 24,
}: DogPhotoProps) {
  const objectUrl = useMediaObjectUrl(mediaId);

  if (objectUrl) {
    return (
      <Image
        src={objectUrl}
        alt={alt}
        fill={false}
        width={shape === "wide" ? 1280 : 320}
        height={shape === "wide" ? 720 : 320}
        unoptimized
        className={`object-cover ${objectPositionClass} ${className}`}
      />
    );
  }

  return (
    <div
      aria-label={alt}
      className={`flex items-center justify-center bg-[var(--bg-elevated)] text-[var(--text-muted)] ${className}`}
    >
      <UlvenikIcon name="dogs" size={iconSize} />
    </div>
  );
}
