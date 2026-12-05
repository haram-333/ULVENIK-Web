import {
  LegalDocumentViewer,
  type LegalSectionItem,
} from "@/features/legal/LegalDocumentViewer";

const TERMS_SECTIONS: readonly LegalSectionItem[] = [
  {
    id: "acceptance",
    heading: "1. Acceptance of Terms",
    paragraphs: [
      "By creating an account or accessing Ulvenik, you agree to comply with these Terms & Conditions governing Ulvenik Core, Sport Pack, and Trainer Pack services.",
    ],
  },
  {
    id: "account-responsibility",
    heading: "2. Accounts & Security",
    paragraphs: [
      "You are responsible for maintaining confidential login credentials and keeping your verified email address up to date.",
    ],
  },
  {
    id: "user-content",
    heading: "3. Your Training, Health & Media Records",
    paragraphs: [
      "You retain full ownership of the dog profiles, training sessions, health logs, notes, documents, photos, and videos you record in Ulvenik.",
    ],
  },
  {
    id: "health-disclaimer",
    heading: "4. Veterinary & Health Information Disclaimer",
    paragraphs: [
      "Ulvenik organises user-entered veterinary, medication, vaccination, titre, and conditioning records. Ulvenik does not provide veterinary diagnosis, dosage advice, immunity guarantees, or reproductive predictions.",
    ],
  },
  {
    id: "subscriptions",
    heading: "5. Subscriptions & Add-On Packs",
    paragraphs: [
      "Optional add-on Packs (Sport Pack and Trainer Pack) unlock dedicated tools on your existing unified Dog IDs. Cancelling an add-on never erases your previously recorded training or competition history.",
    ],
  },
];

export default function TermsPage() {
  return (
    <LegalDocumentViewer
      title="Terms & Conditions"
      lastUpdated="26 November 2026"
      searchPlaceholder="Search Terms & Conditions"
      sections={TERMS_SECTIONS}
    />
  );
}
