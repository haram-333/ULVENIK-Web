"use client";

import { useState } from "react";
import Cropper, { type Area } from "react-easy-crop";
import { renderCroppedImageBlob } from "@/core/repositories/media-repository";
import { Button } from "@/design-system/components/Button";
import { ResponsiveModalOrSheet } from "@/design-system/components/ResponsiveModalOrSheet";

export interface ImageCropperModalProps {
  open: boolean;
  onClose: () => void;
  imageSrc: string;
  aspectMode: "square" | "wide";
  title?: string;
  onSaveCrop: (croppedBlob: Blob) => Promise<void> | void;
}

/**
 * Interactive drag/zoom/reposition photo cropper supporting independent Square (1:1)
 * thumbnail and Wide (16:9) cover crops (Individual Dog Overview & Dogs Handover PDFs).
 */
export function ImageCropperModal({
  open,
  onClose,
  imageSrc,
  aspectMode,
  title,
  onSaveCrop,
}: ImageCropperModalProps) {
  const [crop, setCrop] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const [croppedAreaPixels, setCroppedAreaPixels] = useState<Area | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const aspect = aspectMode === "square" ? 1 : 16 / 9;
  const outputWidth = aspectMode === "square" ? 600 : 1280;
  const outputHeight = aspectMode === "square" ? 600 : 720;

  const handleConfirm = async () => {
    if (!croppedAreaPixels || saving) return;
    setSaving(true);
    setError(null);
    try {
      const blob = await renderCroppedImageBlob(
        imageSrc,
        croppedAreaPixels,
        outputWidth,
        outputHeight,
      );
      await onSaveCrop(blob);
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not crop selected photo.",
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <ResponsiveModalOrSheet
      open={open}
      onClose={onClose}
      title={
        title ??
        (aspectMode === "square"
          ? "Adjust Square Photo"
          : "Adjust Wide Cover Photo")
      }
      maxWidthClass="md:max-w-[760px]"
    >
      <div className="space-y-5">
        <div className="relative h-[300px] w-full overflow-hidden rounded-[12px] border border-[var(--border-hairline)] bg-black sm:h-[340px]">
          <Cropper
            image={imageSrc}
            crop={crop}
            zoom={zoom}
            aspect={aspect}
            onCropChange={setCrop}
            onZoomChange={setZoom}
            onCropComplete={(_, areaPixels) => setCroppedAreaPixels(areaPixels)}
            showGrid={false}
          />
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between font-inter text-[12px] text-[var(--text-secondary)]">
            <label htmlFor="crop-zoom-slider">Zoom</label>
            <span>{zoom.toFixed(1)}×</span>
          </div>
          <input
            id="crop-zoom-slider"
            type="range"
            min={1}
            max={3}
            step={0.05}
            value={zoom}
            onChange={(e) => setZoom(Number(e.target.value))}
            className="w-full accent-[var(--accent-primary)]"
          />
        </div>

        {error ? (
          <p className="font-inter text-[12px] text-[var(--danger-text)]">
            {error}
          </p>
        ) : null}

        <div className="flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-end">
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button
            variant="primary"
            actionIcon="action.save"
            onClick={handleConfirm}
            disabled={saving || !croppedAreaPixels}
          >
            {saving ? "Saving…" : "Save Photo"}
          </Button>
        </div>
      </div>
    </ResponsiveModalOrSheet>
  );
}
