import Dexie, { type Table } from "dexie";
import type {
  AccountRecord,
  AuditLogRecord,
  ClientErrorReportRecord,
  ClientRelationRecord,
  CompetitionRecord,
  DogRecord,
  EquipmentRecord,
  ExerciseRecord,
  FeatureFlagRecord,
  FormDraftRecord,
  GoalRecord,
  HealthRecord,
  HealthReminderRecord,
  HelpArticleAdminRecord,
  HelpArticleFeedbackRecord,
  HomeWidgetRecord,
  HomeworkRecord,
  MediaBlobRecord,
  MediaCollectionRecord,
  MediaItemRecord,
  NotificationRecord,
  RecentSearchRecord,
  RedeemCodeRecord,
  ReleaseNoteAdminRecord,
  RewardRecord,
  SCActivityRecord,
  SessionRecord,
  SharedRecordEntry,
  SharingAuditEvent,
  SkillRecord,
  SmartCollectionRecord,
  SportRecord,
  SupportSubmissionRecord,
  SyncOutboxRecord,
  TimelineAnnotationRecord,
  TrainerNoteRecord,
  TrainerProfileRecord,
  TrainerReportRecord,
  UserCustomCategoryRecord,
} from "./schema";

/**
 * Normalized Local-First IndexedDB Database (Backend Part 2 Page 12 & Scale Design).
 * Compound indexes keep reads under 16ms even with 500+ dogs and 100,000+ sessions.
 * Binary media blobs live cleanly in `mediaBlobs` outside metadata indexes.
 */
export class UlvenikDatabase extends Dexie {
  accounts!: Table<AccountRecord, string>;
  dogs!: Table<DogRecord, string>;
  clientRelations!: Table<ClientRelationRecord, string>;
  sports!: Table<SportRecord, string>;
  skills!: Table<SkillRecord, string>;
  exercises!: Table<ExerciseRecord, string>;
  scActivities!: Table<SCActivityRecord, string>;
  sessions!: Table<SessionRecord, string>;
  healthRecords!: Table<HealthRecord, string>;
  healthReminders!: Table<HealthReminderRecord, string>;
  goals!: Table<GoalRecord, string>;
  competitions!: Table<CompetitionRecord, string>;
  equipment!: Table<EquipmentRecord, string>;
  rewards!: Table<RewardRecord, string>;
  mediaItems!: Table<MediaItemRecord, string>;
  mediaCollections!: Table<MediaCollectionRecord, string>;
  mediaBlobs!: Table<MediaBlobRecord, string>;
  timelineAnnotations!: Table<TimelineAnnotationRecord, string>;
  notifications!: Table<NotificationRecord, string>;
  syncOutbox!: Table<SyncOutboxRecord, string>;
  formDrafts!: Table<FormDraftRecord, string>;
  homeWidgets!: Table<HomeWidgetRecord, string>;
  smartCollections!: Table<SmartCollectionRecord, string>;
  recentSearches!: Table<RecentSearchRecord, string>;
  trainerProfiles!: Table<TrainerProfileRecord, string>;
  trainerNotes!: Table<TrainerNoteRecord, string>;
  homeworkAssignments!: Table<HomeworkRecord, string>;
  sharedRecords!: Table<SharedRecordEntry, string>;
  sharingAuditEvents!: Table<SharingAuditEvent, string>;
  trainerReports!: Table<TrainerReportRecord, string>;
  customCategories!: Table<UserCustomCategoryRecord, string>;
  supportSubmissions!: Table<SupportSubmissionRecord, string>;
  helpFeedback!: Table<HelpArticleFeedbackRecord, string>;
  redeemCodes!: Table<RedeemCodeRecord, string>;
  featureFlags!: Table<FeatureFlagRecord, string>;
  adminReleaseNotes!: Table<ReleaseNoteAdminRecord, string>;
  adminHelpArticles!: Table<HelpArticleAdminRecord, string>;
  clientErrorReports!: Table<ClientErrorReportRecord, string>;
  auditLogs!: Table<AuditLogRecord, string>;

  constructor(dbName = "ulvenik_local_v1") {
    super(dbName);

    const storesV1 = {
      accounts: "id, email, updatedAt, isDeleted",
      dogs: "id, ownerUserId, ownershipGroup, name, isArchived, isDeleted, [ownerUserId+isDeleted], [ownershipGroup+isArchived]",
      clientRelations: "id, ownerUserId, isPinned, isArchived, isDeleted, [ownerUserId+isDeleted]",
      sports: "id, ownerUserId, name, isArchived, isDeleted, [ownerUserId+isArchived]",
      skills: "id, ownerUserId, dogId, sportId, isFocusArea, isArchived, isDeleted, [dogId+isArchived]",
      exercises: "id, ownerUserId, dogId, skillId, isArchived, isDeleted, [skillId+isArchived]",
      scActivities: "id, ownerUserId, dogId, name, isArchived, isDeleted, [dogId+isArchived]",
      sessions:
        "id, ownerUserId, dogId, category, originalDate, isDraft, isArchived, isDeleted, [dogId+originalDate], [dogId+isDraft], [category+originalDate]",
      healthRecords:
        "id, ownerUserId, dogId, category, originalDate, isArchived, isDeleted, [dogId+category+originalDate]",
      healthReminders:
        "id, ownerUserId, dogId, dueAtIso, actionStatus, isDeleted, [dogId+actionStatus]",
      goals:
        "id, ownerUserId, dogId, dueDateIso, completedAtIso, isArchived, isDeleted, [dogId+isArchived]",
      competitions:
        "id, ownerUserId, dogId, sportId, originalDate, isArchived, isDeleted, [dogId+sportId+originalDate]",
      equipment: "id, ownerUserId, name, isArchived, isDeleted, [ownerUserId+isArchived]",
      rewards: "id, ownerUserId, name, isArchived, isDeleted, [ownerUserId+isArchived]",
      mediaItems:
        "id, ownerUserId, dogId, kind, originalDate, isFavourite, isDeleted, [dogId+kind+originalDate]",
      mediaCollections: "id, ownerUserId, dogId, isDeleted",
      mediaBlobs: "key, mediaId, ownerUserId",
      timelineAnnotations:
        "id, ownerUserId, dogId, sourceType, sourceId, originalDate, isFavourite, isTimelineArchived, isDeleted, [dogId+originalDate]",
      notifications:
        "id, ownerUserId, dogId, scheduledAtIso, isRead, isDeleted, [ownerUserId+isRead]",
      syncOutbox:
        "operationId, recordId, recordType, syncStatus, priority, nextRetryAtMs, [syncStatus+priority+nextRetryAtMs]",
      formDrafts: "formKey, ownerUserId, dogId, entityType, updatedAt",
      auditLogs: "id, timestamp, responsibleAdminId, targetId",
    };

    const storesV2 = {
      ...storesV1,
      sessions:
        "id, ownerUserId, dogId, category, originalDate, isDraft, isScheduled, isArchived, isDeleted, [dogId+originalDate], [dogId+isDraft], [category+originalDate]",
      homeWidgets: "id, ownerUserId, widgetType, orderIndex, isDeleted, [ownerUserId+orderIndex]",
    };

    const storesV3 = {
      ...storesV2,
      smartCollections: "id, ownerUserId, dogId, isPinned, isArchived, isDeleted, [ownerUserId+isDeleted]",
      recentSearches: "id, ownerUserId, scope, dogId, createdAt, [ownerUserId+scope]",
    };

    const storesV4 = {
      ...storesV3,
      sports:
        "id, ownerUserId, dogId, name, isArchived, isDeleted, [ownerUserId+isArchived], [dogId+isArchived]",
      clientRelations:
        "id, ownerUserId, isPinned, relationshipStatus, isArchived, isDeleted, [ownerUserId+isDeleted]",
      competitions:
        "id, ownerUserId, dogId, sportId, originalDate, isArchived, isDeleted, [dogId+sportId+originalDate], [dogId+isArchived]",
      trainerProfiles: "id, ownerUserId, isDeleted",
      trainerNotes:
        "id, ownerUserId, clientId, dogId, isPinned, isDeleted, [clientId+isDeleted]",
      homeworkAssignments:
        "id, ownerUserId, clientId, dogId, progressStatus, dueDateIso, isDraft, isArchived, isDeleted, [clientId+isDeleted], [dogId+isDeleted]",
      sharedRecords:
        "id, ownerUserId, clientId, dogId, sourceType, sourceId, shareStatus, isDeleted, [clientId+isDeleted]",
      sharingAuditEvents:
        "id, ownerUserId, clientId, occurredAtIso, isDeleted, [clientId+occurredAtIso]",
      trainerReports:
        "id, ownerUserId, clientId, generatedAtIso, isDeleted, [clientId+generatedAtIso]",
    };

    const storesV5 = {
      ...storesV4,
      customCategories:
        "id, ownerUserId, scope, name, isArchived, isDeleted, [ownerUserId+scope]",
      supportSubmissions:
        "id, ownerUserId, kind, submittedAtIso, isDeleted, [ownerUserId+kind]",
      helpFeedback: "articleId, ownerUserId, updatedAtIso",
    };

    const storesV6 = {
      ...storesV5,
      redeemCodes: "id, code, pack, isActive, createdAtIso",
      featureFlags: "key, enabled, audience, updatedAtIso",
      adminReleaseNotes: "id, version, isPublished, releaseDateIso",
      adminHelpArticles: "id, category, isPublished, updatedAtIso",
      clientErrorReports:
        "id, fingerprint, errorIdentifier, resolved, occurredAtIso",
    };

    this.version(1).stores(storesV1);
    this.version(2).stores(storesV2);
    this.version(3).stores(storesV3);
    this.version(4).stores(storesV4);
    this.version(5).stores(storesV5);
    this.version(6).stores(storesV6);
  }
}

let dbSingleton: UlvenikDatabase | null = null;

export function getUlvenikDb(): UlvenikDatabase {
  if (!dbSingleton) {
    dbSingleton = new UlvenikDatabase();
  }
  return dbSingleton;
}
