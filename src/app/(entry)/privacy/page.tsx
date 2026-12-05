import {
  LegalDocumentViewer,
  type LegalSectionItem,
} from "@/features/legal/LegalDocumentViewer";

const PRIVACY_SECTIONS: readonly LegalSectionItem[] = [
  {
    id: "introduction",
    heading: "1. Introduction",
    paragraphs: [
      "Welcome to Ulvenik. At Ulvenik, we take your privacy seriously and are committed to protecting your personal information and being transparent about how it is collected, used, stored, and safeguarded.",
    ],
  },
  {
    id: "information-collected",
    heading: "2. Information We Collect",
    paragraphs: [
      "Ulvenik collects only the account, dog profile, training, strength and conditioning, health, media, and diagnostic data required to provide your dog training workspace.",
    ],
    bullets: [
      "Account details (display name, email address, verification and authentication settings).",
      "User-entered dog profiles, sessions, health logs, goals, timeline entries, and media.",
      "Optional technical error diagnostics without exposing private training notes or media.",
    ],
  },
  {
    id: "how-we-use",
    heading: "3. How Your Information Is Stored & Protected",
    paragraphs: [
      "Records are stored locally in your device database for offline availability and synchronise privately to your authenticated account when connectivity is active.",
      "Uploaded photos, videos, and documents remain private by default and inherit access permissions from the parent record.",
    ],
  },
  {
    id: "trainer-client-boundaries",
    heading: "4. Trainer Workspace Privacy",
    paragraphs: [
      "When using Trainer Pack tools, client record sharing follows explicit trainer/client permissions. Private trainer notes remain strictly private and are never included in client-visible summaries or exports.",
    ],
  },
  {
    id: "your-rights",
    heading: "5. Your Rights, Data Export & Deletion",
    paragraphs: [
      "You can export your recorded Ulvenik data or request permanent account deletion from Account Settings at any time.",
    ],
  },
];

export default function PrivacyPage() {
  return (
    <LegalDocumentViewer
      title="Privacy Policy"
      lastUpdated="26 November 2026"
      searchPlaceholder="Search Privacy Policy"
      sections={PRIVACY_SECTIONS}
    />
  );
}
