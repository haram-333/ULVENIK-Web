"use client";

import { create } from "zustand";
import {
  DEFAULT_CORE_ENTITLEMENTS,
  type EntitlementState,
} from "@/core/permissions/rbac";

export type DogsViewMode = "list" | "card";

interface WorkspaceUiState {
  activeAccountId: string | null;
  deviceId: string;
  selectedDogId: string | null;
  dogsViewMode: DogsViewMode;
  entitlements: EntitlementState;
  hasUnsavedFormChanges: boolean;

  setActiveAccount: (accountId: string | null) => void;
  setSelectedDogId: (dogId: string | null) => void;
  setDogsViewMode: (mode: DogsViewMode) => void;
  setEntitlements: (entitlements: EntitlementState) => void;
  setHasUnsavedFormChanges: (dirty: boolean) => void;
}

export const useWorkspaceStore = create<WorkspaceUiState>((set) => ({
  activeAccountId: null,
  deviceId: "web-browser-primary",
  selectedDogId: null,
  dogsViewMode: "list",
  entitlements: DEFAULT_CORE_ENTITLEMENTS,
  hasUnsavedFormChanges: false,

  setActiveAccount: (activeAccountId) => set({ activeAccountId }),
  setSelectedDogId: (selectedDogId) => set({ selectedDogId }),
  setDogsViewMode: (dogsViewMode) => set({ dogsViewMode }),
  setEntitlements: (entitlements) => set({ entitlements }),
  setHasUnsavedFormChanges: (hasUnsavedFormChanges) =>
    set({ hasUnsavedFormChanges }),
}));
