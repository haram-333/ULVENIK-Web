/**
 * Normalized Ulvenik Database Schema (Backend & Database Architecture Parts 1, 2, 3, 6).
 * Every entity uses a globally unique client-safe UUID v4 ID, full sync/audit metadata,
 * non-destructive archive flags separated from soft-delete flags, and foreign UUID references
 * rather than duplicated copies.
 */

import type {
  DogOwnershipGroup,
  EntitlementState,
  PlatformRole,
} from "@/core/permissions/rbac";

export type CoreIconActionKey =
  | "nav.home"
  | "nav.dogs"
  | "nav.training"
  | "nav.timeline"
  | "nav.more"
  | "action.play"
  | "action.recordSession"
  | "view.card"
  | "module.sc"
  | "module.rewards"
  | "module.equipment"
  | "module.skills"
  | "module.exercises"
  | "module.goals"
  | "module.progress"
  | "module.health"
  | "module.journey"
  | "module.history"
  | "module.calendar"
  | "meta.notifications";

export type SyncStatus =
  | "synced"
  | "waiting_to_sync"
  | "syncing"
  | "conflict_detected"
  | "failed"
  | "retry_pending";

export interface BaseEntityRecord {
  readonly id: string;
  readonly ownerUserId: string;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly createdByDeviceId: string;
  readonly lastModifiedByDeviceId: string;
  readonly syncStatus: SyncStatus;
  readonly version: number;
  readonly isArchived: boolean;
  readonly isDeleted: boolean;
  readonly deletedAt?: string | null;
}

export type WeightUnit = "kg" | "lb";
export type DistanceUnit = "km" | "mi" | "m";
export type TemperatureUnit = "c" | "f";
export type BodyMeasurementUnit = "cm" | "in";
export type ShortDistanceUnit = "m" | "ft";
export type LiquidVolumeUnit = "ml" | "fl_oz";
export type MeasurementSystemMode = "metric" | "imperial" | "custom";
export type WeekStartDay = "monday" | "sunday";
export type DurationDisplayMode = "compact" | "hhmm";
export type DateFormatPattern = "DD/MM/YYYY" | "MM/DD/YYYY" | "YYYY-MM-DD";
export type TimeFormatMode = "24h" | "12h";

export interface RegionalPreferences {
  readonly countryCode: string;
  readonly languageCode: string;
  readonly useDeviceLanguage?: boolean;
  readonly dateFormat: DateFormatPattern;
  readonly timeFormat: TimeFormatMode;
  readonly weekStartsOn?: WeekStartDay;
  readonly timeZoneIana: string;
  readonly useDeviceTimeZone?: boolean;
  readonly measurementSystem?: MeasurementSystemMode;
  readonly weightUnit: WeightUnit;
  readonly distanceUnit: DistanceUnit;
  readonly temperatureUnit: TemperatureUnit;
  readonly bodyUnit?: BodyMeasurementUnit;
  readonly shortDistanceUnit?: ShortDistanceUnit;
  readonly volumeUnit?: LiquidVolumeUnit;
  readonly durationDisplay?: DurationDisplayMode;
}

export interface NotificationSettings {
  readonly enabled: boolean;
  readonly trainingReminders: boolean;
  readonly scReminders?: boolean;
  readonly healthReminders: boolean;
  readonly medicationReminders?: boolean;
  readonly vaccinationReminders?: boolean;
  readonly vetReminders?: boolean;
  readonly weightReminders?: boolean;
  readonly supplementReminders?: boolean;
  readonly goalReminders: boolean;
  readonly competitionReminders: boolean;
  readonly memoriesReminders?: boolean;
  readonly trainerUpdates?: boolean;
  readonly productNewsEmail?: boolean;
  readonly soundMode?: "device" | "silent";
  readonly appIconBadge?: boolean;
  readonly quietHoursEnabled: boolean;
  readonly quietHoursStart: string; // HH:mm
  readonly quietHoursEnd: string;   // HH:mm
}

export interface StorageSyncPreferences {
  readonly automaticSync: boolean;
  readonly mobileDataSync: boolean;
  readonly wifiOnlyLargeVideos: boolean;
  readonly keepContentOffline: boolean;
  readonly offlineCategories: {
    readonly dogs: boolean;
    readonly training: boolean;
    readonly sc: boolean;
    readonly health: boolean;
    readonly goals: boolean;
    readonly photos: boolean;
    readonly videos: boolean;
    readonly documents: boolean;
  };
  readonly lastDownloadedAtIso?: string | null;
}

export interface AccountRecord extends BaseEntityRecord {
  readonly firstName?: string | null;
  readonly lastName?: string | null;
  readonly displayName: string;
  readonly email: string;
  readonly pendingEmail?: string | null;
  readonly emailVerified: boolean;
  readonly twoFactorEnabled: boolean;
  readonly twoFactorEnabledAtIso?: string | null;
  readonly passwordUpdatedAtIso?: string | null;
  readonly appLockEnabled: boolean;
  readonly autoLockMinutes?: number | null;
  readonly hideNotificationPreviews?: boolean;
  readonly avatarMediaId?: string | null;
  readonly lastSyncedAtIso?: string | null;
  readonly startScreen?: "home" | "training" | "dogs";
  readonly calendarDefaultView?: "month" | "week" | "day";
  readonly storageSyncPrefs?: StorageSyncPreferences;
  readonly role: PlatformRole;
  readonly accountStatus?: "active" | "suspended";
  readonly suspensionReason?: string | null;
  readonly redeemedCodes?: readonly string[];
  readonly entitlements: EntitlementState;
  readonly regional: RegionalPreferences;
  readonly notificationSettings: NotificationSettings;
}

export type DogSex = "male" | "female" | "unknown";

export interface DogRecord extends BaseEntityRecord {
  readonly name: string;
  readonly breed: string;
  readonly sex: DogSex;
  readonly dateOfBirthIso?: string | null;
  readonly ageYearsOverride?: number | null;
  readonly ownershipGroup: DogOwnershipGroup; // Strictly 'my_dogs' | 'client_dogs' (never 'sport_dogs')
  readonly thumbnailMediaId?: string | null;
  readonly coverMediaId?: string | null;
  readonly isMemorial: boolean;
  readonly healthSummaryCache?: string | null;
}

export type TrainerAccessPreset = "read_only" | "training_homework" | "custom";

export interface ClientPermissions {
  readonly preset?: TrainerAccessPreset;
  readonly updatedAtIso?: string | null;
  readonly viewDogProfile?: boolean;
  readonly editDogProfile?: boolean;
  readonly changeDogPhoto?: boolean;
  readonly viewTraining: boolean;
  readonly addTrainingSessions?: boolean;
  readonly editTrainingSessions?: boolean;
  readonly deleteTrainerSessions?: boolean;
  readonly viewSC: boolean;
  readonly addSCSessions?: boolean;
  readonly editSCSessions?: boolean;
  readonly deleteSCSessions?: boolean;
  readonly viewSport?: boolean;
  readonly addSportSessions?: boolean;
  readonly editSportSessions?: boolean;
  readonly viewHealth: boolean;
  readonly addHealthRecords?: boolean;
  readonly editHealthRecords?: boolean;
  readonly viewGoals: boolean;
  readonly createGoals?: boolean;
  readonly editGoals?: boolean;
  readonly completeGoals?: boolean;
  readonly viewHomework?: boolean;
  readonly createHomework?: boolean;
  readonly editHomework?: boolean;
  readonly archiveHomework?: boolean;
  readonly viewMedia: boolean;
  readonly uploadMedia?: boolean;
  readonly deleteTrainerMedia?: boolean;
  readonly viewTimeline: boolean;
  readonly viewReports: boolean;
  readonly createReports?: boolean;
  readonly shareRecords?: boolean;
}

export type ClientRelationshipStatus = "active" | "inactive";
export type ClientInvitationStatus = "not_invited" | "pending" | "connected";

export interface ClientRelationRecord extends BaseEntityRecord {
  readonly clientName: string;
  readonly firstName?: string | null;
  readonly lastName?: string | null;
  readonly preferredName?: string | null;
  readonly companyName?: string | null;
  readonly clientEmail?: string | null;
  readonly phone?: string | null;
  readonly alternativePhone?: string | null;
  readonly countryCode?: string | null;
  readonly addressLine1?: string | null;
  readonly addressLine2?: string | null;
  readonly city?: string | null;
  readonly countyState?: string | null;
  readonly postcode?: string | null;
  readonly country?: string | null;
  readonly emergencyContactName?: string | null;
  readonly emergencyContactPhone?: string | null;
  readonly vetPracticeName?: string | null;
  readonly vetPracticePhone?: string | null;
  readonly dogIds: readonly string[];
  readonly assignedTrainerId: string;
  readonly isPinned: boolean;
  readonly relationshipStatus?: ClientRelationshipStatus;
  readonly invitationStatus?: ClientInvitationStatus;
  readonly clientSinceIso?: string | null;
  readonly lastActivityAtIso?: string | null;
  readonly hasTrainingPlan?: boolean;
  readonly archivedAtIso?: string | null;
  readonly permissions: ClientPermissions;
  /** Strictly private to trainer; never exported into client views or reports */
  readonly privateTrainerNotes: string;
}

export interface SportRecord extends BaseEntityRecord {
  readonly dogId?: string | null;
  readonly name: string;
  readonly description?: string | null;
  readonly notes?: string | null;
  readonly coverMediaId?: string | null;
  readonly linkedSkillIds?: readonly string[];
  readonly linkedExerciseIds?: readonly string[];
  readonly archivedAtIso?: string | null;
}

export interface SkillRecord extends BaseEntityRecord {
  readonly dogId: string;
  readonly sportId?: string | null;
  readonly name: string;
  readonly description?: string | null;
  readonly notes?: string | null;
  readonly coverMediaId?: string | null;
  readonly isFocusArea: boolean;
}

export interface ExerciseRecord extends BaseEntityRecord {
  readonly dogId: string;
  readonly skillId: string;
  readonly name: string;
  readonly description?: string | null;
  readonly notes?: string | null;
  readonly coverMediaId?: string | null;
}

export type SCMetricKind =
  | "repetitions"
  | "sets"
  | "duration_seconds"
  | "distance"
  | "resistance_weight";

export interface SCMetricSpec {
  readonly kind: SCMetricKind;
  readonly unit?: WeightUnit | DistanceUnit;
}

export interface SCActivityRecord extends BaseEntityRecord {
  readonly dogId: string;
  readonly name: string;
  readonly description?: string | null;
  readonly enabledMetrics: readonly SCMetricSpec[];
}

export type SessionCategory = "training" | "sc" | "sport";
export type SessionRating = "excellent" | "good" | "mixed" | "needs_work";

export interface SessionSkillItem {
  readonly skillId: string;
  readonly skillNameSnapshot?: string | null;
  readonly exerciseId?: string | null;
  readonly exerciseNameSnapshot?: string | null;
  readonly successRatePercent?: number | null; // Optional 0-100 on Training exercises only
}

export interface SessionSCMeasurementValue {
  readonly repetitions?: number | null;
  readonly sets?: number | null;
  readonly durationSeconds?: number | null;
  readonly distanceValue?: number | null;
  readonly distanceUnit?: DistanceUnit | null;
  readonly weightValue?: number | null;
  readonly weightUnit?: WeightUnit | null;
}

export interface SessionSCItem {
  readonly activityId: string;
  readonly activityNameSnapshot?: string | null;
  readonly measurements: SessionSCMeasurementValue;
}

export interface SessionSportItem {
  readonly sportId: string;
  readonly skillIds: readonly string[];
  readonly exerciseIds: readonly string[];
  readonly optionalDurationSeconds?: number | null;
}

export interface LatLngPoint {
  readonly lat: number;
  readonly lng: number;
}

/**
 * One underlying Session record regardless of how many Skills, Exercises, S&C Activities,
 * or Sports are linked inside it (prevents double-counting across dog stats).
 */
export interface SessionRecord extends BaseEntityRecord {
  readonly dogId: string;
  readonly category: SessionCategory;
  readonly title: string;
  readonly originalDate: string; // ISO date/time; editable historic & pre-signup date
  readonly durationSeconds: number;
  readonly timerUsed: boolean;
  readonly purpose?: string | null;
  readonly locationId?: string | null;
  readonly locationName?: string | null;
  readonly latitude?: number | null;
  readonly longitude?: number | null;
  readonly gpsRoute?: readonly LatLngPoint[] | null;
  readonly weather?: string | null;
  readonly rating?: SessionRating | null;
  readonly notes?: string | null;
  readonly trainingItems: readonly SessionSkillItem[];
  readonly scItems: readonly SessionSCItem[];
  readonly sportItems: readonly SessionSportItem[];
  readonly rewardIds: readonly string[];
  readonly equipmentIds: readonly string[];
  readonly mediaIds: readonly string[];
  readonly isDraft: boolean;
  readonly draftLastEditedAt?: string | null;
  /** Scheduled session metadata (Home Today/Upcoming & Dog Overview Today's Focus) */
  readonly isScheduled?: boolean;
  readonly scheduledAtIso?: string | null;
  readonly scheduledStatus?: "planned" | "completed" | "cancelled";
}

export type HealthCategory =
  | "weight"
  | "body_condition"
  | "medication"
  | "supplement"
  | "vaccination"
  | "parasite_prevention"
  | "vet_visit"
  | "allergy_condition"
  | "injury_rehab"
  | "reproductive"
  | "document"
  | "other";

export type ReproductiveArea =
  | "heat_cycle"
  | "mating_record"
  | "pregnancy_record"
  | "whelping_record"
  | "male_reproductive"
  | "spay_neuter";

export type HealthSeverity = "mild" | "moderate" | "severe";
export type HealthStatusValue =
  | "active"
  | "recovering"
  | "resolved"
  | "completed"
  | "discontinued"
  | "planned";

export interface HealthDoseLogEntry {
  readonly id: string;
  readonly loggedAtIso: string;
  readonly status: "given" | "skipped";
  readonly notes?: string | null;
}

export interface HealthRecordDetails {
  readonly subType?: string | null; // e.g. "titre_test", "allergy", "condition", "injury", "rehab"
  readonly nextDueIso?: string | null;
  readonly endDateIso?: string | null;
  readonly dosage?: string | null;
  readonly frequency?: string | null;
  readonly brand?: string | null;
  readonly purpose?: string | null;
  readonly vetPractice?: string | null;
  readonly veterinarian?: string | null;
  readonly batchNumber?: string | null;
  readonly titreDiseases?: string | null;
  readonly titreResult?: string | null;
  readonly parasiteType?: "flea" | "tick" | "worming" | "other" | null;
  readonly diagnosisFindings?: string | null;
  readonly treatmentRecommendations?: string | null;
  readonly followUpIso?: string | null;
  readonly symptoms?: string | null;
  readonly severity?: HealthSeverity | null;
  readonly vetConfirmed?: boolean | null;
  readonly managementPlan?: string | null;
  readonly conditionStatus?: "active" | "resolved" | null;
  readonly bodyArea?: string | null;
  readonly injuryStatus?: "active" | "recovering" | "resolved" | null;
  readonly durationMinutes?: number | null;
  readonly practitionerClinic?: string | null;
  readonly linkedInjuryId?: string | null;
  readonly linkedRecordId?: string | null;
  readonly doseLogs?: readonly HealthDoseLogEntry[];
  // Reproductive internal area metadata (5 areas; zero automatic fertility/due-date prediction)
  readonly heatEndDateIso?: string | null;
  readonly dischargeBleeding?: string | null;
  readonly behaviours?: string | null;
  readonly standingHeatDates?: string | null;
  readonly nextExpectedSeasonIso?: string | null;
  readonly matingTime?: string | null;
  readonly matingType?: "natural" | "artificial_insemination" | null;
  readonly partnerNameBreed?: string | null;
  readonly linkedHeatCycleId?: string | null;
  readonly additionalMatingDates?: readonly string[];
  readonly linkedMatingId?: string | null;
  readonly confirmationDateIso?: string | null;
  readonly confirmationMethod?: string | null;
  readonly expectedDueDateIso?: string | null;
  readonly pregnancyStatus?: "suspected" | "confirmed" | "completed" | "unsuccessful" | null;
  readonly linkedPregnancyId?: string | null;
  readonly totalPuppiesBorn?: number | null;
  readonly maleCount?: number | null;
  readonly femaleCount?: number | null;
  readonly liveBirths?: number | null;
  readonly stillbirths?: number | null;
  readonly complications?: string | null;
  readonly fertilityTestResults?: string | null;
  readonly pregnancyConfirmed?: "yes" | "no" | "unknown" | null;
  readonly litterOutcome?: string | null;
  readonly procedureType?: string | null;
  readonly recoveryNotes?: string | null;
  readonly reminderEnabled?: boolean;
  readonly reminderLeadOption?: "at_time" | "1_hour_before" | "1_day_before" | "custom" | null;
}

export interface HealthRecord extends BaseEntityRecord {
  readonly dogId: string;
  readonly category: HealthCategory;
  readonly originalDate: string;
  readonly title: string;
  readonly notes?: string | null;
  readonly numericValue?: number | null;
  readonly unit?: WeightUnit | TemperatureUnit | string | null;
  readonly bodyConditionScore?: number | null; // 1-9 BCS
  readonly prescribedBy?: string | null;       // Medications only (never Supplements)
  readonly administrationMethod?: string | null; // Medications only
  readonly isActiveTreatment?: boolean | null;
  readonly reproductiveArea?: ReproductiveArea | null;
  readonly mediaIds: readonly string[];
  readonly archivedAtIso?: string | null;
  readonly details?: HealthRecordDetails;
}

export type ReminderRepeatRule = "none" | "daily" | "weekly" | "monthly" | "custom";
export type NotificationTimingOption = "at_time" | "1_hour_before" | "1_day_before" | "custom";

export interface HealthReminderRecord extends BaseEntityRecord {
  readonly dogId: string;
  readonly title: string;
  readonly category: HealthCategory | "titre_test" | "custom";
  readonly linkedHealthRecordId?: string | null;
  readonly dueAtIso: string;
  readonly repeatRule: ReminderRepeatRule;
  readonly customIntervalDays?: number | null;
  readonly actionStatus: "pending" | "completed" | "skipped" | "dismissed";
  readonly notes?: string | null;
  readonly notificationsEnabled?: boolean;
  readonly notificationTiming?: NotificationTimingOption;
  readonly customLeadMinutes?: number | null;
  readonly completedAtIso?: string | null;
}

export type GoalMode = "measurable" | "milestone";
export type GoalPriority = "low" | "medium" | "high";
export type GoalCategoryKey =
  | "training"
  | "sc"
  | "health"
  | "sport"
  | "competition"
  | "behaviour"
  | "personal"
  | "custom";

export type GoalTargetRefType =
  | "dog"
  | "skill"
  | "exercise"
  | "sc_activity"
  | "health"
  | "health_record"
  | "sport"
  | "competition";

export type GoalAutoSourceKey =
  | "training_sessions"
  | "skill_sessions"
  | "exercise_sessions"
  | "sc_sessions"
  | "sc_activity_sessions"
  | "sport_sessions"
  | "competitions"
  | "weight_records"
  | "health_records"
  | "photos_uploaded"
  | "videos_uploaded";

export interface GoalLinkedRecordRef {
  readonly refType: GoalTargetRefType;
  readonly refId: string;
  readonly labelSnapshot?: string | null;
}

export interface GoalMilestoneItem {
  readonly id: string;
  readonly title: string;
  readonly completed: boolean;
}

export interface GoalHistoryEntry {
  readonly id: string;
  readonly timestampIso: string;
  readonly label: string;
}

export interface GoalRecord extends BaseEntityRecord {
  readonly dogId: string;
  readonly title: string;
  readonly description?: string | null;
  readonly category?: GoalCategoryKey;
  readonly customCategoryLabel?: string | null;
  readonly mode: GoalMode;
  readonly targetValue?: number | null;
  readonly currentValue: number;
  readonly unit?: string | null;
  readonly milestones?: readonly GoalMilestoneItem[];
  readonly dueDateIso?: string | null;
  readonly priority?: GoalPriority | null;
  readonly completedAtIso?: string | null;
  readonly pausedAtIso?: string | null;
  readonly linkedRefType?: GoalTargetRefType | null;
  readonly linkedRefId?: string | null;
  readonly linkedRefs?: readonly GoalLinkedRecordRef[];
  readonly autoSource?: GoalAutoSourceKey | null;
  readonly notes?: string | null;
  readonly reminderEnabled?: boolean;
  readonly reminderDueIso?: string | null;
  readonly reminderRepeatRule?: ReminderRepeatRule | null;
  readonly reminderLeadOption?: NotificationTimingOption | null;
  readonly history?: readonly GoalHistoryEntry[];
  /** False by default; only explicitly opted-in linked goals advance automatically */
  readonly autoTrackQualifyingSessions: boolean;
}

export interface CompetitionScoreField {
  readonly label: string;
  readonly value: string;
}

export interface CompetitionRecord extends BaseEntityRecord {
  readonly dogId: string;
  readonly sportId: string;
  readonly title: string;
  readonly originalDate: string;
  readonly startTime?: string | null;
  readonly endTime?: string | null;
  readonly locationName?: string | null;
  readonly venueName?: string | null;
  readonly address?: string | null;
  readonly country?: string | null;
  readonly organisationClub?: string | null;
  readonly competitionClass?: string | null;
  readonly entryNumber?: string | null;
  readonly handlerName?: string | null;
  readonly judgeName?: string | null;
  readonly overallResult?: string | null;
  readonly placement?: string | null;
  readonly statusOverride?: "upcoming" | "in_progress" | "completed" | "cancelled" | "withdrawn" | null;
  readonly notes?: string | null;
  readonly customScores: readonly CompetitionScoreField[];
  readonly mediaIds: readonly string[];
  readonly reminderLeadDays?: number | null;
  readonly reminderEnabled?: boolean;
  readonly reminderLeadOption?: NotificationTimingOption | null;
  readonly customLeadMinutes?: number | null;
  readonly archivedAtIso?: string | null;
}

export interface EquipmentRecord extends BaseEntityRecord {
  readonly name: string;
  readonly equipmentType?: string | null;
  readonly iconKey?: string | null;
  readonly colorHex?: string | null;
  readonly notes?: string | null;
  readonly archivedAtIso?: string | null;
}

export interface RewardRecord extends BaseEntityRecord {
  readonly name: string;
  readonly rewardType: string;
  readonly notes?: string | null;
  readonly archivedAtIso?: string | null;
}

export interface UserCustomCategoryRecord extends BaseEntityRecord {
  readonly scope: "reward" | "equipment";
  readonly name: string;
}

export type MediaKind = "photo" | "video" | "document";

export interface MediaItemRecord extends BaseEntityRecord {
  readonly dogId: string;
  readonly kind: MediaKind;
  readonly title?: string | null;
  readonly fileName: string;
  readonly mimeType: string;
  readonly sizeBytes: number;
  readonly durationSeconds?: number | null;
  readonly originalDate: string;
  readonly localBlobKey?: string | null;
  readonly thumbnailBlobKey?: string | null;
  readonly remoteStoragePath?: string | null;
  readonly linkedSessionIds: readonly string[];
  readonly linkedHealthIds: readonly string[];
  readonly linkedCompetitionIds: readonly string[];
  readonly collectionIds: readonly string[];
  readonly isFavourite: boolean;
  readonly notes?: string | null;
}

export interface MediaCollectionRecord extends BaseEntityRecord {
  readonly dogId: string;
  readonly name: string;
  readonly description?: string | null;
}

/** Binary payloads stored outside relational indexes (Backend Part 2 Pages 10-11) */
export interface MediaBlobRecord {
  readonly key: string;
  readonly mediaId: string;
  readonly ownerUserId: string;
  readonly blob: Blob;
  readonly createdAt: string;
}

export type TimelineSourceType =
  | "session"
  | "health"
  | "goal"
  | "competition"
  | "milestone";

export interface TimelineAnnotationRecord extends BaseEntityRecord {
  readonly dogId: string;
  readonly sourceType: TimelineSourceType;
  readonly sourceId: string;
  readonly originalDate: string;
  readonly title?: string | null;
  readonly notes?: string | null;
  readonly mediaIds?: readonly string[];
  readonly isFavourite: boolean;
  readonly isTimelineArchived: boolean;
  readonly archivedAtIso?: string | null;
  readonly snapshotTitle?: string | null;
  readonly snapshotSubLabel?: string | null;
  readonly latitude?: number | null;
  readonly longitude?: number | null;
  readonly locationLabel?: string | null;
  readonly gpsRoute?: readonly LatLngPoint[] | null;
}

export type NotificationCategoryType =
  | "training"
  | "sc"
  | "health"
  | "goals"
  | "calendar"
  | "timeline"
  | "system";

export type NotificationPriorityLevel = "high" | "normal" | "low";

export interface NotificationRecord extends BaseEntityRecord {
  readonly dogId?: string | null;
  readonly notificationType:
    | "training_reminder"
    | "health_reminder"
    | "goal_reminder"
    | "competition_reminder"
    | "system";
  readonly category?: NotificationCategoryType | null;
  readonly priority?: NotificationPriorityLevel | null;
  readonly title: string;
  readonly body: string;
  readonly scheduledAtIso: string;
  readonly deliveredAtIso?: string | null;
  readonly linkedSourceType?: TimelineSourceType | "reminder" | null;
  readonly linkedSourceId?: string | null;
  readonly isRead: boolean; // Separated cleanly from underlying record completion
  readonly isDismissed?: boolean;
  readonly dismissedAtIso?: string | null;
}

export type SmartCollectionRecordType =
  | "all"
  | "training"
  | "sc"
  | "health"
  | "goal"
  | "milestone"
  | "competition";

export interface SmartCollectionRecord extends BaseEntityRecord {
  readonly dogId: string;
  readonly name: string;
  readonly recordType: SmartCollectionRecordType;
  readonly requireMedia: boolean;
  readonly minDurationMinutes?: number | null;
  readonly isPinned: boolean;
}

export interface RecentSearchRecord {
  readonly id: string;
  readonly ownerUserId: string;
  readonly scope: "global" | "calendar" | "viewed";
  readonly dogId?: string | null;
  readonly query: string;
  readonly targetRoute?: string | null;
  readonly targetSubLabel?: string | null;
  readonly createdAt: string;
}

export type SyncPriority = 1 | 2 | 3;

export interface SyncOutboxRecord {
  readonly operationId: string;
  readonly recordId: string;
  readonly recordType: string;
  readonly actionType: "create" | "update" | "archive" | "restore" | "soft_delete";
  readonly createdAt: string;
  readonly recordVersion: number;
  readonly syncStatus: SyncStatus;
  readonly retryCount: number;
  readonly nextRetryAtMs: number;
  readonly priority: SyncPriority;
  readonly payloadJson?: string;
}

export interface FormDraftRecord {
  readonly formKey: string;
  readonly ownerUserId: string;
  readonly dogId?: string | null;
  readonly entityType: string;
  readonly payloadJson: string;
  readonly updatedAt: string;
}

export type HomeWidgetType =
  | "recent_records"
  | "todays_records"
  | "upcoming_health_reminders"
  | "latest_weight"
  | "active_goals"
  | "recent_photos"
  | "recent_videos";

export type HomeWidgetSize = "small" | "medium" | "large";

export interface HomeWidgetRecord extends BaseEntityRecord {
  readonly widgetType: HomeWidgetType;
  readonly size: HomeWidgetSize;
  /** 'all_dogs' or specific Dog UUID */
  readonly scopedDogId: string;
  readonly orderIndex: number;
}

export interface CropAreaPixels {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

export interface AuditLogRecord {
  readonly id: string;
  readonly timestamp: string;
  readonly responsibleAdminId: string;
  readonly actionType: string;
  readonly targetId: string;
  readonly metadataSummary: string;
  readonly beforeSnapshot?: string | null;
  readonly afterSnapshot?: string | null;
}

export interface TrainerQualificationItem {
  readonly id: string;
  readonly title: string;
  readonly awardingBody?: string | null;
  readonly awardedDateIso?: string | null;
  readonly expiryDateIso?: string | null;
  readonly doesNotExpire: boolean;
}

export type TrainerServicePricingMode = "fixed" | "on_enquiry";
export type TrainerServicePriceBasis = "session" | "hour" | "day" | "package";

export interface TrainerServiceItem {
  readonly id: string;
  readonly name: string;
  readonly description?: string | null;
  readonly durationLabel?: string | null;
  readonly pricingMode: TrainerServicePricingMode;
  readonly priceAmount?: number | null;
  readonly currencyCode?: string | null;
  readonly priceBasis?: TrainerServicePriceBasis | null;
}

export interface TrainerProfileRecord extends BaseEntityRecord {
  readonly trainerName: string;
  readonly businessName?: string | null;
  readonly bio?: string | null;
  readonly contactEmail?: string | null;
  readonly instagramHandle?: string | null;
  readonly websiteUrl?: string | null;
  readonly expertiseTags: readonly string[];
  readonly qualifications: readonly TrainerQualificationItem[];
  readonly services: readonly TrainerServiceItem[];
  readonly photoMediaId?: string | null;
  readonly coverMediaId?: string | null;
}

export type TrainerNoteCategory =
  | "general"
  | "training"
  | "behaviour"
  | "health"
  | "progress";

export interface TrainerNoteRecord extends BaseEntityRecord {
  readonly clientId: string;
  readonly dogId?: string | null;
  readonly sessionId?: string | null;
  readonly category: TrainerNoteCategory;
  readonly title: string;
  readonly content: string;
  readonly isPinned: boolean;
  readonly attachmentMediaIds: readonly string[];
  /** Strictly trainer-private; never exported or exposed to client sharing/reports */
  readonly isPrivate: true;
}

export type HomeworkProgressStatus =
  | "not_started"
  | "in_progress"
  | "awaiting_review"
  | "completed";

export type HomeworkDeliveryStatus = "draft" | "sent" | "received" | "failed";

export interface HomeworkRecord extends BaseEntityRecord {
  readonly clientId: string;
  readonly dogId: string;
  readonly dogIds?: readonly string[];
  readonly title: string;
  readonly instructions: string;
  readonly frequencyNote?: string | null;
  readonly progressStatus: HomeworkProgressStatus;
  readonly dueDateIso?: string | null;
  readonly priority?: GoalPriority | null;
  readonly linkedRefs: readonly GoalLinkedRecordRef[];
  readonly mediaIds: readonly string[];
  readonly isDraft: boolean;
  readonly isSentToClient: boolean;
  readonly sentAtIso?: string | null;
  readonly deliveryStatus: HomeworkDeliveryStatus;
  readonly submittedAtIso?: string | null;
  readonly completedAtIso?: string | null;
  readonly clientUpdateNotes?: string | null;
  readonly archivedAtIso?: string | null;
}

export type SharedRecordSourceType =
  | "session"
  | "health"
  | "goal"
  | "homework"
  | "competition"
  | "report"
  | "media";

export type SharedRecordAccessLevel = "can_view" | "can_comment" | "can_edit";
export type SharedRecordLifecycleStatus =
  | "shared"
  | "invitation_pending"
  | "access_expired"
  | "revoked";

export interface SharedRecordEntry extends BaseEntityRecord {
  readonly clientId: string;
  readonly dogId: string;
  readonly sourceType: SharedRecordSourceType;
  readonly sourceId: string;
  readonly direction: "shared_with_client" | "shared_by_client";
  readonly accessLevel: SharedRecordAccessLevel;
  readonly shareStatus: SharedRecordLifecycleStatus;
  readonly expiresAtIso?: string | null;
  readonly sharedAtIso: string;
  readonly revokedAtIso?: string | null;
  readonly recordTitleSnapshot: string;
}

export interface SharingAuditEvent extends BaseEntityRecord {
  readonly clientId: string;
  readonly dogId?: string | null;
  readonly actorLabel: string;
  readonly recipientLabel: string;
  readonly recordTypeLabel: string;
  readonly recordTitleSnapshot: string;
  readonly actionLabel: string;
  readonly previousAccess?: string | null;
  readonly newAccess?: string | null;
  readonly occurredAtIso: string;
}

export interface TrainerReportRecord extends BaseEntityRecord {
  readonly clientId: string;
  readonly dogIds: readonly string[];
  readonly title: string;
  readonly reportType: string;
  readonly startDateIso?: string | null;
  readonly endDateIso?: string | null;
  readonly includedSections: readonly string[];
  readonly recommendationsText?: string | null;
  readonly nextSessionPlanText?: string | null;
  readonly summaryMetricsSnapshot: string;
  readonly byteSize: number;
  readonly generatedAtIso: string;
  readonly isShared: boolean;
  readonly sharedWithRecipient?: string | null;
  readonly lastSharedAtIso?: string | null;
}

export type SupportSubmissionKind =
  | "contact_support"
  | "bug_report"
  | "feature_request";

export type BugSeverityLevel = "critical" | "major" | "minor" | "enhancement";

export type FeatureRequestWorkflowStatus =
  | "under_review"
  | "planned"
  | "in_development"
  | "testing"
  | "released"
  | "not_planned";

export interface SupportSubmissionRecord extends BaseEntityRecord {
  readonly kind: SupportSubmissionKind;
  readonly category: string;
  readonly title: string;
  readonly message: string;
  readonly stepsToReproduce?: string | null;
  readonly replyEmail?: string | null;
  readonly includeDeviceDetails: boolean;
  readonly deviceDetailsSummary?: string | null;
  readonly attachmentNames: readonly string[];
  readonly status: "received" | "under_review" | "in_progress" | "resolved";
  readonly submittedAtIso: string;
  readonly severity?: BugSeverityLevel | null;
  readonly featureStatus?: FeatureRequestWorkflowStatus | null;
  readonly adminResponseNote?: string | null;
  readonly updatedByAdminId?: string | null;
  readonly triagedAtIso?: string | null;
}

export interface HelpArticleFeedbackRecord {
  readonly articleId: string;
  readonly ownerUserId: string;
  readonly helpful: boolean;
  readonly updatedAtIso: string;
}

export type RedeemCodeTargetPack = "sport_pack" | "trainer_pack" | "all_packs";

export interface RedeemCodeRecord {
  readonly id: string;
  readonly code: string;
  readonly pack: RedeemCodeTargetPack;
  readonly maxRedemptions: number;
  readonly redemptionCount: number;
  readonly isActive: boolean;
  readonly createdAtIso: string;
  readonly expiresAtIso?: string | null;
  readonly createdByAdminId: string;
  readonly notes?: string | null;
}

export type FeatureFlagAudience =
  | "all"
  | "beta_tester"
  | "sport_pack"
  | "trainer_pack"
  | "administrators";

export interface FeatureFlagRecord {
  readonly key: string;
  readonly name: string;
  readonly description: string;
  readonly enabled: boolean;
  readonly rolloutPercent: number;
  readonly audience: FeatureFlagAudience;
  readonly updatedAtIso: string;
  readonly updatedByAdminId: string;
}

export interface ReleaseNoteAdminRecord {
  readonly id: string;
  readonly version: string;
  readonly buildNumber: string;
  readonly releaseDateIso: string;
  readonly summary: string;
  readonly added: readonly string[];
  readonly improved: readonly string[];
  readonly fixed: readonly string[];
  readonly isPublished: boolean;
  readonly publishedAtIso: string;
  readonly authorAdminId: string;
}

export interface HelpArticleAdminRecord {
  readonly id: string;
  readonly category: string;
  readonly title: string;
  readonly summary: string;
  readonly steps: readonly string[];
  readonly isPublished: boolean;
  readonly updatedAtIso: string;
  readonly authorAdminId: string;
}

export interface ClientErrorReportRecord {
  readonly id: string;
  readonly errorIdentifier: string;
  readonly fingerprint: string;
  readonly message: string;
  readonly stackTrace?: string | null;
  readonly appVersion: string;
  readonly osBrowser: string;
  readonly syncStatusSnapshot: string;
  readonly occurredAtIso: string;
  readonly resolved: boolean;
}
