"use client";

import { useLiveQuery } from "dexie-react-hooks";
import type { Route } from "next";
import Link from "next/link";
import { useState, type FormEvent } from "react";
import { getUlvenikDb } from "@/core/db/dexie-db";
import type {
  TrainerQualificationItem,
  TrainerServiceItem,
  TrainerServicePriceBasis,
  TrainerServicePricingMode,
} from "@/core/db/schema";
import { generateRecordId } from "@/core/sync/offline-engine";
import { useActiveAccountContext } from "@/core/repositories/account-repository";
import { updateTrainerProfile } from "@/core/repositories/trainer-repository";
import { Button } from "@/design-system/components/Button";
import { Card } from "@/design-system/components/Card";
import { Container } from "@/design-system/components/Container";
import { ResponsiveModalOrSheet } from "@/design-system/components/ResponsiveModalOrSheet";
import { UlvenikIcon } from "@/design-system/icons/UlvenikIcon";
import { TrainerPackGate } from "./TrainerPackGate";

/**
 * Unified Trainer Profile (`/trainer/profile`, `ULVENIK_More_Frontend_Review pp. 5-6`):
 * - One single saved business & trainer identity across all entry routes
 * - Separate focused forms for Add Bio, Add Expertise, Add Contact, Qualifications, Services
 * - Overall Edit Trainer Profile pencil modal for editing the entire profile at once
 * - ZERO sample years-on-Ulvenik, ZERO fake verified/accredited claims.
 */
export function TrainerProfileView() {
  const accountCtx = useActiveAccountContext();

  const bundle = useLiveQuery(async () => {
    const db = getUlvenikDb();
    const [profile, clients, dogs, sessions] = await Promise.all([
      db.trainerProfiles
        .where("ownerUserId")
        .equals(accountCtx.ownerUserId)
        .filter((p) => !p.isDeleted)
        .first(),
      db.clientRelations
        .filter((c) => !c.isDeleted && !c.isArchived && (c.relationshipStatus ?? "active") === "active")
        .toArray(),
      db.dogs.filter((d) => !d.isDeleted && !d.isArchived && d.ownershipGroup === "client_dogs").toArray(),
      db.sessions.filter((s) => !s.isDeleted && !s.isDraft && !s.isScheduled).toArray(),
    ]);
    const clientDogIds = new Set(dogs.map((d) => d.id));
    const clientSessionsCount = sessions.filter((s) => clientDogIds.has(s.dogId)).length;
    return {
      profile: profile ?? null,
      activeClientsCount: clients.length,
      clientDogsCount: dogs.length,
      clientSessionsCount,
    };
  }, [accountCtx.ownerUserId]);

  const p = bundle?.profile;
  const effectiveTrainerName =
    p?.trainerName || accountCtx.displayName || "";

  // Focused Modals (each saves directly to the unified trainer profile store)
  const [fullEditOpen, setFullEditOpen] = useState(false);
  const [bioOpen, setBioOpen] = useState(false);
  const [expertiseOpen, setExpertiseOpen] = useState(false);
  const [contactOpen, setContactOpen] = useState(false);
  const [qualOpen, setQualOpen] = useState(false);
  const [serviceOpen, setServiceOpen] = useState(false);

  // Full Edit state
  const [fTrainerName, setFTrainerName] = useState("");
  const [fBusinessName, setFBusinessName] = useState("");
  const [fBio, setFBio] = useState("");
  const [fEmail, setFEmail] = useState("");
  const [fInsta, setFInsta] = useState("");
  const [fWebsite, setFWebsite] = useState("");
  const [fTagDraft, setFTagDraft] = useState("");
  const [fTags, setFTags] = useState<string[]>([]);
  const [formError, setFormError] = useState<string | null>(null);

  // Focused Bio / Expertise / Contact states
  const [bioOnly, setBioOnly] = useState("");
  const [expTagsOnly, setExpTagsOnly] = useState<string[]>([]);
  const [expInput, setExpInput] = useState("");
  const [contactEmailOnly, setContactEmailOnly] = useState("");
  const [contactInstaOnly, setContactInstaOnly] = useState("");
  const [contactWebOnly, setContactWebOnly] = useState("");

  // Qualification form state
  const [editingQualId, setEditingQualId] = useState<string | null>(null);
  const [qTitle, setQTitle] = useState("");
  const [qBody, setQBody] = useState("");
  const [qAwarded, setQAwarded] = useState("");
  const [qExpiry, setQExpiry] = useState("");
  const [qNoExpiry, setQNoExpiry] = useState(true);

  // Service form state
  const [editingServiceId, setEditingServiceId] = useState<string | null>(null);
  const [sName, setSName] = useState("");
  const [sDesc, setSDesc] = useState("");
  const [sDuration, setSDuration] = useState("");
  const [sPricingMode, setSPricingMode] = useState<TrainerServicePricingMode>("fixed");
  const [sAmount, setSAmount] = useState("");
  const [sCurrency, setSCurrency] = useState("GBP");
  const [sBasis, setSBasis] = useState<TrainerServicePriceBasis>("session");

  const writeCtx = {
    ownerUserId: accountCtx.ownerUserId,
    deviceId: accountCtx.deviceId,
  };

  const openFullEdit = () => {
    setFTrainerName(effectiveTrainerName);
    setFBusinessName(p?.businessName ?? "");
    setFBio(p?.bio ?? "");
    setFEmail(p?.contactEmail ?? "");
    setFInsta(p?.instagramHandle ?? "");
    setFWebsite(p?.websiteUrl ?? "");
    setFTags(p?.expertiseTags ? [...p.expertiseTags] : []);
    setFormError(null);
    setFullEditOpen(true);
  };

  const handleSaveFullEdit = async (e: FormEvent) => {
    e.preventDefault();
    if (fEmail.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(fEmail.trim())) {
      setFormError("Enter a valid contact email address.");
      return;
    }
    if (
      fWebsite.trim() &&
      !/^https?:\/\//i.test(fWebsite.trim())
    ) {
      setFormError("Website URL must start with http:// or https://.");
      return;
    }
    await updateTrainerProfile(
      writeCtx,
      {
        trainerName: fTrainerName.trim(),
        businessName: fBusinessName.trim() || null,
        bio: fBio.trim() || null,
        contactEmail: fEmail.trim() || null,
        instagramHandle: fInsta.trim() || null,
        websiteUrl: fWebsite.trim() || null,
        expertiseTags: fTags,
      },
      accountCtx.displayName,
    );
    setFullEditOpen(false);
  };

  const handleSaveQualification = async (e: FormEvent) => {
    e.preventDefault();
    if (!qTitle.trim()) return;
    const current = p?.qualifications ? [...p.qualifications] : [];
    const nextItem: TrainerQualificationItem = {
      id: editingQualId ?? generateRecordId(),
      title: qTitle.trim(),
      awardingBody: qBody.trim() || null,
      awardedDateIso: qAwarded || null,
      expiryDateIso: qNoExpiry ? null : qExpiry || null,
      doesNotExpire: qNoExpiry,
    };
    const nextList = editingQualId
      ? current.map((item) => (item.id === editingQualId ? nextItem : item))
      : [...current, nextItem];
    await updateTrainerProfile(
      writeCtx,
      { qualifications: nextList },
      accountCtx.displayName,
    );
    setQualOpen(false);
  };

  const handleSaveService = async (e: FormEvent) => {
    e.preventDefault();
    if (!sName.trim()) return;
    const current = p?.services ? [...p.services] : [];
    const nextItem: TrainerServiceItem = {
      id: editingServiceId ?? generateRecordId(),
      name: sName.trim(),
      description: sDesc.trim() || null,
      durationLabel: sDuration.trim() || null,
      pricingMode: sPricingMode,
      priceAmount:
        sPricingMode === "fixed" && sAmount.trim() !== ""
          ? Number(sAmount)
          : null,
      currencyCode: sPricingMode === "fixed" ? sCurrency : null,
      priceBasis: sPricingMode === "fixed" ? sBasis : null,
    };
    const nextList = editingServiceId
      ? current.map((item) => (item.id === editingServiceId ? nextItem : item))
      : [...current, nextItem];
    await updateTrainerProfile(
      writeCtx,
      { services: nextList },
      accountCtx.displayName,
    );
    setServiceOpen(false);
  };

  return (
    <TrainerPackGate>
      <Container preset="workspace" className="space-y-6 pb-12">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Link
              href="/trainer"
              aria-label="Back to Trainer Workspace"
              className="inline-flex h-10 w-10 items-center justify-center rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-section)] text-[var(--text-primary)] hover:border-[var(--accent-moss)]"
            >
              <UlvenikIcon action="action.back" size={18} />
            </Link>
            <div>
              <p className="font-inter text-[12px] font-medium uppercase tracking-[0.08em] text-[var(--accent-mint)]">
                Trainer Identity
              </p>
              <h1 className="flex items-center gap-2.5 font-barlow text-[28px] font-extrabold uppercase leading-none sm:text-[34px]">
                <UlvenikIcon action="trainer.profile" size={24} className="text-[var(--accent-mint)]" />
                <span>Trainer Profile</span>
              </h1>
            </div>
          </div>

          <Button variant="secondary" actionIcon="action.edit" onClick={openFullEdit}>
            Edit Trainer Profile
          </Button>
        </div>

        {/* Scope Clarification & Single Identity Header */}
        <Card padding="lg" className="space-y-3">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="font-barlow text-[24px] font-bold uppercase tracking-[0.03em]">
                {p?.businessName || effectiveTrainerName || "Set Up Your Trainer Profile"}
              </h2>
              {p?.businessName && effectiveTrainerName ? (
                <p className="font-inter text-[13px] font-medium text-[var(--accent-mint)]">
                  {effectiveTrainerName}
                </p>
              ) : null}
            </div>
            <span className="rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-1 font-inter text-[11px] text-[var(--text-muted)]">
              Shared only with invited clients
            </span>
          </div>

          <div className="grid grid-cols-3 gap-3 pt-2">
            <Link href={"/trainer/clients" as Route} className="rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3 hover:border-[var(--accent-moss)]">
              <p className="font-inter text-[11px] uppercase tracking-[0.06em] text-[var(--text-muted)]">
                Active Clients
              </p>
              <p className="mt-1 font-barlow text-[22px] font-bold">
                {bundle?.activeClientsCount ?? 0}
              </p>
            </Link>
            <div className="rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3">
              <p className="font-inter text-[11px] uppercase tracking-[0.06em] text-[var(--text-muted)]">
                Client Dogs
              </p>
              <p className="mt-1 font-barlow text-[22px] font-bold">
                {bundle?.clientDogsCount ?? 0}
              </p>
            </div>
            <div className="rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3">
              <p className="font-inter text-[11px] uppercase tracking-[0.06em] text-[var(--text-muted)]">
                Client Sessions
              </p>
              <p className="mt-1 font-barlow text-[22px] font-bold">
                {bundle?.clientSessionsCount ?? 0}
              </p>
            </div>
          </div>
        </Card>

        {/* Focused Bio Card */}
        <Card padding="lg" className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-barlow text-[18px] font-bold uppercase tracking-[0.04em]">
              Bio
            </h3>
            <Button
              variant="secondary"
              onClick={() => {
                setBioOnly(p?.bio ?? "");
                setBioOpen(true);
              }}
            >
              {p?.bio ? "Edit Bio" : "Add Bio"}
            </Button>
          </div>
          <p className="font-inter text-[13px] leading-[1.6] text-[var(--text-secondary)]">
            {p?.bio || "Introduce your training philosophy, experience and focus areas."}
          </p>
        </Card>

        {/* Focused Expertise Tags Card */}
        <Card padding="lg" className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-barlow text-[18px] font-bold uppercase tracking-[0.04em]">
              Expertise
            </h3>
            <Button
              variant="secondary"
              onClick={() => {
                setExpTagsOnly(p?.expertiseTags ? [...p.expertiseTags] : []);
                setExpInput("");
                setExpertiseOpen(true);
              }}
            >
              {p && p.expertiseTags.length > 0 ? "Edit Expertise" : "Add Expertise"}
            </Button>
          </div>
          {!p || p.expertiseTags.length === 0 ? (
            <p className="font-inter text-[13px] text-[var(--text-muted)]">
              No expertise tags added yet.
            </p>
          ) : (
            <div className="flex flex-wrap gap-2">
              {p.expertiseTags.map((tag) => (
                <span
                  key={tag}
                  className="rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-1 font-inter text-[12px] font-medium text-[var(--text-primary)]"
                >
                  {tag}
                </span>
              ))}
            </div>
          )}
        </Card>

        {/* Focused Contact Card */}
        <Card padding="lg" className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-barlow text-[18px] font-bold uppercase tracking-[0.04em]">
              Business Contact
            </h3>
            <Button
              variant="secondary"
              onClick={() => {
                setContactEmailOnly(p?.contactEmail ?? "");
                setContactInstaOnly(p?.instagramHandle ?? "");
                setContactWebOnly(p?.websiteUrl ?? "");
                setFormError(null);
                setContactOpen(true);
              }}
            >
              {p?.contactEmail || p?.instagramHandle || p?.websiteUrl
                ? "Edit Contact"
                : "Add Contact"}
            </Button>
          </div>
          {!p?.contactEmail && !p?.instagramHandle && !p?.websiteUrl ? (
            <p className="font-inter text-[13px] text-[var(--text-muted)]">
              No business email or website added yet.
            </p>
          ) : (
            <div className="space-y-1.5 font-inter text-[13px] text-[var(--text-secondary)]">
              {p.contactEmail ? <p>Email: {p.contactEmail}</p> : null}
              {p.instagramHandle ? <p>Instagram: {p.instagramHandle}</p> : null}
              {p.websiteUrl ? <p>Website: {p.websiteUrl}</p> : null}
            </div>
          )}
        </Card>

        {/* Qualifications (zero automatic verified badges) */}
        <Card padding="lg" className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-barlow text-[18px] font-bold uppercase tracking-[0.04em]">
              Qualifications
            </h3>
            <Button
              variant="secondary"
              actionIcon="action.add"
              onClick={() => {
                setEditingQualId(null);
                setQTitle("");
                setQBody("");
                setQAwarded("");
                setQExpiry("");
                setQNoExpiry(true);
                setQualOpen(true);
              }}
            >
              Add Qualification
            </Button>
          </div>

          {!p || p.qualifications.length === 0 ? (
            <p className="font-inter text-[13px] text-[var(--text-muted)]">
              Add relevant certifications or academic credentials.
            </p>
          ) : (
            <div className="space-y-2.5">
              {p.qualifications.map((q) => (
                <div
                  key={q.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-4 py-3"
                >
                  <div>
                    <p className="font-inter text-[14px] font-semibold">{q.title}</p>
                    <p className="font-inter text-[12px] text-[var(--text-muted)]">
                      {[
                        q.awardingBody,
                        q.awardedDateIso ? `Awarded ${q.awardedDateIso}` : null,
                        q.doesNotExpire
                          ? "Does not expire"
                          : q.expiryDateIso
                            ? `Expires ${q.expiryDateIso}`
                            : null,
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingQualId(q.id);
                        setQTitle(q.title);
                        setQBody(q.awardingBody ?? "");
                        setQAwarded(q.awardedDateIso ?? "");
                        setQExpiry(q.expiryDateIso ?? "");
                        setQNoExpiry(q.doesNotExpire);
                        setQualOpen(true);
                      }}
                      className="font-inter text-[12px] text-[var(--accent-mint)] hover:underline"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await updateTrainerProfile(
                          writeCtx,
                          {
                            qualifications: p.qualifications.filter((x) => x.id !== q.id),
                          },
                          accountCtx.displayName,
                        );
                      }}
                      className="font-inter text-[12px] text-[var(--danger-text)] hover:underline"
                    >
                      Remove
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>

        {/* Services */}
        <Card padding="lg" className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-barlow text-[18px] font-bold uppercase tracking-[0.04em]">
              Services
            </h3>
            <Button
              variant="secondary"
              actionIcon="action.add"
              onClick={() => {
                setEditingServiceId(null);
                setSName("");
                setSDesc("");
                setSDuration("");
                setSPricingMode("fixed");
                setSAmount("");
                setSCurrency("GBP");
                setSBasis("session");
                setServiceOpen(true);
              }}
            >
              Add Service
            </Button>
          </div>

          {!p || p.services.length === 0 ? (
            <p className="font-inter text-[13px] text-[var(--text-muted)]">
              List coaching packages or 1-to-1 services clients can ask you about.
            </p>
          ) : (
            <div className="space-y-2.5">
              {p.services.map((s) => {
                const priceStr =
                  s.pricingMode === "on_enquiry"
                    ? "Price on enquiry"
                    : typeof s.priceAmount === "number"
                      ? `${s.currencyCode ?? ""} ${s.priceAmount} / ${s.priceBasis ?? "session"}`.trim()
                      : "Custom rate";
                return (
                  <div
                    key={s.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-4 py-3"
                  >
                    <div>
                      <p className="font-inter text-[14px] font-semibold">
                        {s.name}
                      </p>
                      <p className="font-inter text-[12px] text-[var(--text-muted)]">
                        {[s.durationLabel, priceStr, s.description]
                          .filter(Boolean)
                          .join(" · ")}
                      </p>
                    </div>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingServiceId(s.id);
                          setSName(s.name);
                          setSDesc(s.description ?? "");
                          setSDuration(s.durationLabel ?? "");
                          setSPricingMode(s.pricingMode);
                          setSAmount(
                            typeof s.priceAmount === "number" ? String(s.priceAmount) : "",
                          );
                          setSCurrency(s.currencyCode ?? "GBP");
                          setSBasis(s.priceBasis ?? "session");
                          setServiceOpen(true);
                        }}
                        className="font-inter text-[12px] text-[var(--accent-mint)] hover:underline"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await updateTrainerProfile(
                            writeCtx,
                            { services: p.services.filter((x) => x.id !== s.id) },
                            accountCtx.displayName,
                          );
                        }}
                        className="font-inter text-[12px] text-[var(--danger-text)] hover:underline"
                      >
                        Remove
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </Card>

        {/* Full Edit Trainer Profile Modal */}
        <ResponsiveModalOrSheet
          open={fullEditOpen}
          onClose={() => setFullEditOpen(false)}
          title="Edit Trainer Profile"
        >
          <form onSubmit={handleSaveFullEdit} className="space-y-4">
            <div className="space-y-1.5">
              <label className="block font-inter text-[13px] font-medium">
                Trainer Name
              </label>
              <input
                type="text"
                value={fTrainerName}
                onChange={(e) => setFTrainerName(e.target.value)}
                className="min-h-[42px] w-full rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 font-inter text-[14px]"
              />
            </div>
            <div className="space-y-1.5">
              <label className="block font-inter text-[13px] font-medium">
                Business Name (Optional)
              </label>
              <input
                type="text"
                value={fBusinessName}
                onChange={(e) => setFBusinessName(e.target.value)}
                className="min-h-[42px] w-full rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 font-inter text-[14px]"
              />
            </div>
            <div className="space-y-1.5">
              <label className="block font-inter text-[13px] font-medium">
                Bio (Optional)
              </label>
              <textarea
                rows={3}
                value={fBio}
                onChange={(e) => setFBio(e.target.value)}
                className="w-full rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2 font-inter text-[14px]"
              />
            </div>
            <div className="space-y-1.5">
              <label className="block font-inter text-[13px] font-medium">
                Contact Email (Optional)
              </label>
              <input
                type="email"
                value={fEmail}
                onChange={(e) => setFEmail(e.target.value)}
                className="min-h-[42px] w-full rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 font-inter text-[14px]"
              />
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label className="block font-inter text-[13px] font-medium">
                  Instagram (Optional)
                </label>
                <input
                  type="text"
                  value={fInsta}
                  onChange={(e) => setFInsta(e.target.value)}
                  className="min-h-[42px] w-full rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 font-inter text-[14px]"
                />
              </div>
              <div className="space-y-1.5">
                <label className="block font-inter text-[13px] font-medium">
                  Website URL (Optional)
                </label>
                <input
                  type="url"
                  value={fWebsite}
                  onChange={(e) => setFWebsite(e.target.value)}
                  placeholder="https://"
                  className="min-h-[42px] w-full rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 font-inter text-[14px]"
                />
              </div>
            </div>

            <div className="space-y-2">
              <label className="block font-inter text-[13px] font-medium">
                Expertise Tags
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={fTagDraft}
                  onChange={(e) => setFTagDraft(e.target.value)}
                  placeholder="Add expertise tag"
                  className="min-h-[40px] flex-1 rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 font-inter text-[13px]"
                />
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => {
                    const clean = fTagDraft.trim();
                    if (!clean || fTags.includes(clean)) return;
                    setFTags((prev) => [...prev, clean]);
                    setFTagDraft("");
                  }}
                >
                  Add Tag
                </Button>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {fTags.map((tag) => (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => setFTags((prev) => prev.filter((t) => t !== tag))}
                    className="rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2.5 py-1 font-inter text-[12px]"
                  >
                    {tag} ×
                  </button>
                ))}
              </div>
            </div>

            {formError ? (
              <p className="font-inter text-[12px] text-[var(--danger-text)]">{formError}</p>
            ) : null}

            <div className="flex justify-end gap-2">
              <Button type="button" variant="secondary" onClick={() => setFullEditOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" actionIcon="action.save">
                Save Changes
              </Button>
            </div>
          </form>
        </ResponsiveModalOrSheet>

        {/* Focused Bio Form */}
        <ResponsiveModalOrSheet
          open={bioOpen}
          onClose={() => setBioOpen(false)}
          title="Bio"
        >
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await updateTrainerProfile(
                writeCtx,
                { bio: bioOnly.trim() || null },
                accountCtx.displayName,
              );
              setBioOpen(false);
            }}
            className="space-y-4"
          >
            <textarea
              rows={5}
              value={bioOnly}
              onChange={(e) => setBioOnly(e.target.value)}
              placeholder="Write your trainer bio..."
              className="w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 py-2.5 font-inter text-[14px]"
            />
            <div className="flex justify-end gap-2">
              <Button type="button" variant="secondary" onClick={() => setBioOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" actionIcon="action.save">
                Save Bio
              </Button>
            </div>
          </form>
        </ResponsiveModalOrSheet>

        {/* Focused Expertise Form */}
        <ResponsiveModalOrSheet
          open={expertiseOpen}
          onClose={() => setExpertiseOpen(false)}
          title="Expertise"
        >
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await updateTrainerProfile(
                writeCtx,
                { expertiseTags: expTagsOnly },
                accountCtx.displayName,
              );
              setExpertiseOpen(false);
            }}
            className="space-y-4"
          >
            <div className="flex gap-2">
              <input
                type="text"
                value={expInput}
                onChange={(e) => setExpInput(e.target.value)}
                placeholder="e.g. Gundogs, Reactivity, Agility"
                className="min-h-[42px] flex-1 rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 font-inter text-[13px]"
              />
              <Button
                type="button"
                variant="secondary"
                onClick={() => {
                  const clean = expInput.trim();
                  if (!clean || expTagsOnly.includes(clean)) return;
                  setExpTagsOnly((prev) => [...prev, clean]);
                  setExpInput("");
                }}
              >
                Add
              </Button>
            </div>
            <div className="flex flex-wrap gap-2">
              {expTagsOnly.map((tag) => (
                <button
                  key={tag}
                  type="button"
                  onClick={() =>
                    setExpTagsOnly((prev) => prev.filter((t) => t !== tag))
                  }
                  className="rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-1 font-inter text-[12px]"
                >
                  {tag} ×
                </button>
              ))}
            </div>
            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="secondary"
                onClick={() => setExpertiseOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit" actionIcon="action.save">
                Save Expertise
              </Button>
            </div>
          </form>
        </ResponsiveModalOrSheet>

        {/* Focused Contact Form */}
        <ResponsiveModalOrSheet
          open={contactOpen}
          onClose={() => setContactOpen(false)}
          title="Business Contact"
        >
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (
                contactEmailOnly.trim() &&
                !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contactEmailOnly.trim())
              ) {
                setFormError("Enter a valid contact email.");
                return;
              }
              await updateTrainerProfile(
                writeCtx,
                {
                  contactEmail: contactEmailOnly.trim() || null,
                  instagramHandle: contactInstaOnly.trim() || null,
                  websiteUrl: contactWebOnly.trim() || null,
                },
                accountCtx.displayName,
              );
              setContactOpen(false);
            }}
            className="space-y-4"
          >
            <div className="space-y-1.5">
              <label className="block font-inter text-[13px] font-medium">
                Email (Optional)
              </label>
              <input
                type="email"
                value={contactEmailOnly}
                onChange={(e) => setContactEmailOnly(e.target.value)}
                className="min-h-[42px] w-full rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 font-inter text-[14px]"
              />
            </div>
            <div className="space-y-1.5">
              <label className="block font-inter text-[13px] font-medium">
                Instagram Handle (Optional)
              </label>
              <input
                type="text"
                value={contactInstaOnly}
                onChange={(e) => setContactInstaOnly(e.target.value)}
                className="min-h-[42px] w-full rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 font-inter text-[14px]"
              />
            </div>
            <div className="space-y-1.5">
              <label className="block font-inter text-[13px] font-medium">
                Website URL (Optional)
              </label>
              <input
                type="url"
                value={contactWebOnly}
                onChange={(e) => setContactWebOnly(e.target.value)}
                placeholder="https://"
                className="min-h-[42px] w-full rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 font-inter text-[14px]"
              />
            </div>
            {formError ? (
              <p className="font-inter text-[12px] text-[var(--danger-text)]">{formError}</p>
            ) : null}
            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="secondary"
                onClick={() => setContactOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit" actionIcon="action.save">
                Save Contact
              </Button>
            </div>
          </form>
        </ResponsiveModalOrSheet>

        {/* Focused Qualification Modal */}
        <ResponsiveModalOrSheet
          open={qualOpen}
          onClose={() => setQualOpen(false)}
          title={editingQualId ? "Edit Qualification" : "Add Qualification"}
        >
          <form onSubmit={handleSaveQualification} className="space-y-4">
            <div className="space-y-1.5">
              <label className="block font-inter text-[13px] font-medium">
                Qualification Title *
              </label>
              <input
                type="text"
                required
                value={qTitle}
                onChange={(e) => setQTitle(e.target.value)}
                className="min-h-[42px] w-full rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 font-inter text-[14px]"
              />
            </div>
            <div className="space-y-1.5">
              <label className="block font-inter text-[13px] font-medium">
                Awarding Body / Organisation (Optional)
              </label>
              <input
                type="text"
                value={qBody}
                onChange={(e) => setQBody(e.target.value)}
                className="min-h-[42px] w-full rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 font-inter text-[14px]"
              />
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label className="block font-inter text-[13px] font-medium">
                  Date Awarded (Optional)
                </label>
                <input
                  type="date"
                  value={qAwarded}
                  onChange={(e) => setQAwarded(e.target.value)}
                  className="min-h-[42px] w-full rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 font-inter text-[14px]"
                />
              </div>
              {!qNoExpiry ? (
                <div className="space-y-1.5">
                  <label className="block font-inter text-[13px] font-medium">
                    Expiry Date
                  </label>
                  <input
                    type="date"
                    value={qExpiry}
                    onChange={(e) => setQExpiry(e.target.value)}
                    className="min-h-[42px] w-full rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 font-inter text-[14px]"
                  />
                </div>
              ) : null}
            </div>
            <label className="flex items-center gap-2 font-inter text-[13px]">
              <input
                type="checkbox"
                checked={qNoExpiry}
                onChange={(e) => setQNoExpiry(e.target.checked)}
                className="h-4 w-4 accent-[var(--accent-primary)]"
              />
              <span>Does not expire</span>
            </label>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="secondary" onClick={() => setQualOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={!qTitle.trim()}>
                Save Qualification
              </Button>
            </div>
          </form>
        </ResponsiveModalOrSheet>

        {/* Focused Service Modal */}
        <ResponsiveModalOrSheet
          open={serviceOpen}
          onClose={() => setServiceOpen(false)}
          title={editingServiceId ? "Edit Service" : "Add Service"}
        >
          <form onSubmit={handleSaveService} className="space-y-4">
            <div className="space-y-1.5">
              <label className="block font-inter text-[13px] font-medium">
                Service Name *
              </label>
              <input
                type="text"
                required
                value={sName}
                onChange={(e) => setSName(e.target.value)}
                placeholder="e.g. 1-to-1 Obedience Coaching"
                className="min-h-[42px] w-full rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 font-inter text-[14px]"
              />
            </div>
            <div className="space-y-1.5">
              <label className="block font-inter text-[13px] font-medium">
                Description (Optional)
              </label>
              <textarea
                rows={2}
                value={sDesc}
                onChange={(e) => setSDesc(e.target.value)}
                className="w-full rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2 font-inter text-[13px]"
              />
            </div>
            <div className="space-y-1.5">
              <label className="block font-inter text-[13px] font-medium">
                Duration (Optional)
              </label>
              <input
                type="text"
                value={sDuration}
                onChange={(e) => setSDuration(e.target.value)}
                placeholder="e.g. 60 minutes"
                className="min-h-[42px] w-full rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 font-inter text-[14px]"
              />
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setSPricingMode("fixed")}
                className={`min-h-[38px] flex-1 rounded-[10px] border px-3 font-inter text-[12px] font-medium ${
                  sPricingMode === "fixed"
                    ? "border-[var(--accent-mint)] bg-[var(--accent-primary)]/18"
                    : "border-[var(--border-hairline)]"
                }`}
              >
                Specify Rate
              </button>
              <button
                type="button"
                onClick={() => setSPricingMode("on_enquiry")}
                className={`min-h-[38px] flex-1 rounded-[10px] border px-3 font-inter text-[12px] font-medium ${
                  sPricingMode === "on_enquiry"
                    ? "border-[var(--accent-mint)] bg-[var(--accent-primary)]/18"
                    : "border-[var(--border-hairline)]"
                }`}
              >
                Price on Enquiry
              </button>
            </div>
            {sPricingMode === "fixed" ? (
              <div className="grid grid-cols-3 gap-2">
                <input
                  type="number"
                  min={0}
                  step="any"
                  value={sAmount}
                  onChange={(e) => setSAmount(e.target.value)}
                  placeholder="Amount"
                  className="min-h-[40px] rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 font-inter text-[13px]"
                />
                <input
                  type="text"
                  maxLength={5}
                  value={sCurrency}
                  onChange={(e) => setSCurrency(e.target.value.toUpperCase())}
                  placeholder="GBP"
                  className="min-h-[40px] rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 font-inter text-[13px]"
                />
                <select
                  value={sBasis}
                  onChange={(e) => setSBasis(e.target.value as TrainerServicePriceBasis)}
                  className="min-h-[40px] rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2 font-inter text-[13px]"
                >
                  <option value="session">Per session</option>
                  <option value="hour">Per hour</option>
                  <option value="day">Per day</option>
                  <option value="package">Package</option>
                </select>
              </div>
            ) : null}
            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="secondary"
                onClick={() => setServiceOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={!sName.trim()}>
                Save Service
              </Button>
            </div>
          </form>
        </ResponsiveModalOrSheet>
      </Container>
    </TrainerPackGate>
  );
}
