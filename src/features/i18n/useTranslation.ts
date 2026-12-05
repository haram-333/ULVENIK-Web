"use client";

import { useEffect } from "react";
import {
  getTranslationsForLanguage,
  type UlvenikUiDictionary,
} from "@/core/i18n/translations";
import { useActiveAccountContext } from "@/core/repositories/account-repository";
import { useUlvenikTheme } from "@/design-system/providers/ThemeProvider";

export function useUlvenikTranslations(): {
  readonly dict: UlvenikUiDictionary;
  readonly isRtl: boolean;
  readonly languageCode: string;
} {
  const accountCtx = useActiveAccountContext();
  const { direction, setDirection } = useUlvenikTheme();
  const languageCode = accountCtx.account?.regional.languageCode ?? "en-GB";
  const resolved = getTranslationsForLanguage(languageCode);

  useEffect(() => {
    const targetDir = resolved.isRtl ? "rtl" : "ltr";
    if (direction !== targetDir) {
      setDirection(targetDir);
    }
  }, [resolved.isRtl, direction, setDirection]);

  return {
    dict: resolved.dict,
    isRtl: resolved.isRtl,
    languageCode,
  };
}
