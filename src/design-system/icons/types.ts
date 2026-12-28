/**
 * Official Ulvenik SVG Icon Registry & Action Contract.
 * Every identifier corresponds 1:1 to a vector file in public/icons/ulvenik/*.svg
 * (ported from c:\Users\Haram\Desktop\ULVENIK\assets\icons\ulvenik).
 */
export const ULVENIK_ICON_NAMES = [
  "add",
  "back",
  "calendar",
  "card_view",
  "clients",
  "completed",
  "details",
  "dogs",
  "edit",
  "equipment",
  "exercises",
  "favourite",
  "favourite_filled",
  "goals",
  "health",
  "history",
  "home",
  "journey",
  "list_view",
  "male",
  "more",
  "notifications",
  "overflow_menu",
  "play",
  "progress",
  "record_session",
  "rewards",
  "save",
  "scheduled_training",
  "search",
  "skills",
  "sort",
  "strength_conditioning",
  "timeline",
  "trainer_notes",
  "trainer_profile",
  "training",
  "training_time",
] as const;

export type UlvenikIconName = (typeof ULVENIK_ICON_NAMES)[number];

/**
 * Icon slots explicitly flagged as awaiting final bespoke SVG delivery in
 * ULVENIK_Dogs_Goals_COMPLETE_Icons_Fixed.pdf.
 * Isolated here so final SVGs swap cleanly in one edit without touching features.
 */
export type PendingIconSlot =
  | "archive"
  | "delete"
  | "link"
  | "automatic"
  | "manual"
  | "filter"
  | "sport";

export interface PendingIconSlotMeta {
  readonly slot: PendingIconSlot;
  readonly fallbackUlvenikIcon: UlvenikIconName | null;
  readonly status: "awaiting_owner_svg" | "using_contextual_text_label";
}

export const PENDING_ICON_SLOTS: Record<PendingIconSlot, PendingIconSlotMeta> = {
  archive: {
    slot: "archive",
    fallbackUlvenikIcon: "history",
    status: "awaiting_owner_svg",
  },
  delete: {
    slot: "delete",
    fallbackUlvenikIcon: null,
    status: "using_contextual_text_label",
  },
  link: {
    slot: "link",
    fallbackUlvenikIcon: "add",
    status: "awaiting_owner_svg",
  },
  automatic: {
    slot: "automatic",
    fallbackUlvenikIcon: null,
    status: "using_contextual_text_label",
  },
  manual: {
    slot: "manual",
    fallbackUlvenikIcon: "edit",
    status: "awaiting_owner_svg",
  },
  filter: {
    slot: "filter",
    fallbackUlvenikIcon: "sort",
    status: "awaiting_owner_svg",
  },
  sport: {
    slot: "sport",
    fallbackUlvenikIcon: "goals",
    status: "awaiting_owner_svg",
  },
} as const;

/**
 * Semantic Action -> Official SVG Icon Map.
 * Guarantees buttons across the entire app always use the right approved icon.
 */
export const ULVENIK_ACTION_ICON_MAP = {
  "nav.home": "home",
  "nav.dogs": "dogs",
  "nav.training": "training",
  "nav.timeline": "timeline",
  "nav.more": "more",

  "action.startSession": "record_session",
  "action.recordSession": "record_session",
  "action.quickLog": "add",
  "action.add": "add",
  "action.save": "save",
  "action.edit": "edit",
  "action.back": "back",
  "action.play": "play",
  "action.search": "search",
  "action.sort": "sort",
  "action.overflow": "overflow_menu",
  "action.details": "details",
  "action.completed": "completed",

  "view.list": "list_view",
  "view.card": "card_view",

  "state.favourite": "favourite",
  "state.favouriteFilled": "favourite_filled",

  "module.sc": "strength_conditioning",
  "module.rewards": "rewards",
  "module.equipment": "equipment",
  "module.skills": "skills",
  "module.exercises": "exercises",
  "module.goals": "goals",
  "module.progress": "progress",
  "module.health": "health",
  "module.journey": "journey",
  "module.history": "history",
  "module.scheduled": "scheduled_training",
  "module.trainingTime": "training_time",
  "module.calendar": "calendar",

  "meta.notifications": "notifications",
  "meta.male": "male",

  "trainer.clients": "clients",
  "trainer.notes": "trainer_notes",
  "trainer.profile": "trainer_profile",
} as const satisfies Record<string, UlvenikIconName>;

export type UlvenikActionKey = keyof typeof ULVENIK_ACTION_ICON_MAP;
