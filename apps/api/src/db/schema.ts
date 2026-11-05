import {
  pgTable,
  text,
  varchar,
  timestamp,
  bigint,
  integer,
  boolean,
  jsonb,
  doublePrecision,
  index,
  pgEnum,
} from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';

export const recordingTypeEnum = pgEnum('recording_type', ['video', 'photo', 'audio']);
export const recordingStatusEnum = pgEnum('recording_status', [
  'pending',
  'saving',
  'saved',
  'failed',
]);
export const reportStatusEnum = pgEnum('report_status', ['submitted', 'failed', 'revoked']);

export const devices = pgTable(
  'devices',
  {
    npubHex: varchar('npub_hex', { length: 64 }).primaryKey(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    lastSeenAt: timestamp('last_seen_at', { withTimezone: true }).notNull().defaultNow(),
    label: text('label'),
    recoveryPhraseSetUp: boolean('recovery_phrase_set_up').notNull().default(false),
    metadata: jsonb('metadata').$type<Record<string, unknown>>(),
  },
  (t) => ({
    lastSeenIdx: index('devices_last_seen_idx').on(t.lastSeenAt),
  })
);

export const recordings = pgTable(
  'recordings',
  {
    id: varchar('id', { length: 26 }).primaryKey(),
    deviceNpubHex: varchar('device_npub_hex', { length: 64 })
      .notNull()
      .references(() => devices.npubHex, { onDelete: 'restrict' }),
    type: recordingTypeEnum('type').notNull(),
    status: recordingStatusEnum('status').notNull().default('pending'),
    title: text('title'),
    capturedAt: timestamp('captured_at', { withTimezone: true }).notNull(),
    serverReceivedAt: timestamp('server_received_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    durationSeconds: integer('duration_seconds').notNull().default(0),
    sizeBytes: bigint('size_bytes', { mode: 'number' }).notNull().default(sql`0`),
    locationLabel: text('location_label'),
    latitude: text('latitude'),
    longitude: text('longitude'),
    storageKey: text('storage_key'),
    mediaSha256: varchar('media_sha256', { length: 64 }),
    nostrEventId: varchar('nostr_event_id', { length: 64 }),
    nostrPublishedAt: timestamp('nostr_published_at', { withTimezone: true }),

    transcriptOriginal: text('transcript_original'),
    transcriptEnglish: text('transcript_english'),
    language: varchar('language', { length: 8 }),
    languageName: text('language_name'),
    translationConfidence: text('translation_confidence'),
    translationConfidenceReason: text('translation_confidence_reason'),
    translationSegments: jsonb('translation_segments').$type<
      { text: string; confidence: number; note?: string }[]
    >(),
    incidentSummary: text('incident_summary'),
    incidentType: text('incident_type'),
    incidentSeverity: text('incident_severity'),
    keyEvents: text('key_events').array().default(sql`'{}'::text[]`),
    entitiesObserved: text('entities_observed').array().default(sql`'{}'::text[]`),
    claimedFacts: text('claimed_facts').array().default(sql`'{}'::text[]`),
    topics: text('topics').array().default(sql`'{}'::text[]`),
    urgency: text('urgency'),
    emotionalTone: text('emotional_tone'),
    riskToReporter: text('risk_to_reporter'),
    corroborationNeeded: text('corroboration_needed').array().default(sql`'{}'::text[]`),
    sentiment: text('sentiment'),
    sentimentScore: text('sentiment_score'),
    aiAnalyzedAt: timestamp('ai_analyzed_at', { withTimezone: true }),

    visualObservations: text('visual_observations'),
    onScreenContent: text('on_screen_content'),
    audioVisualMismatch: text('audio_visual_mismatch'),
    videoAnalysisModel: text('video_analysis_model'),

    aiCheckVerdict: text('ai_check_verdict'),
    aiCheckScore: doublePrecision('ai_check_score'),
    aiCheckDeepfakeScore: doublePrecision('ai_check_deepfake_score'),
    aiCheckSource: text('ai_check_source'),
    aiCheckProvider: text('ai_check_provider'),
    aiCheckedAt: timestamp('ai_checked_at', { withTimezone: true }),
  },
  (t) => ({
    deviceIdx: index('recordings_device_idx').on(t.deviceNpubHex),
    statusIdx: index('recordings_status_idx').on(t.status),
    capturedIdx: index('recordings_captured_idx').on(t.capturedAt),
  })
);

export const reportLinks = pgTable(
  'report_links',
  {
    id: varchar('id', { length: 26 }).primaryKey(),
    recordingId: varchar('recording_id', { length: 26 })
      .notNull()
      .references(() => recordings.id, { onDelete: 'cascade' }),
    pawavoxOrgId: text('pawavox_org_id').notNull(),
    pawavoxOrgSlug: text('pawavox_org_slug'),
    pawavoxOrgName: text('pawavox_org_name'),
    pawavoxFeedbackId: text('pawavox_feedback_id'),
    status: reportStatusEnum('status').notNull().default('submitted'),
    submittedAt: timestamp('submitted_at', { withTimezone: true }).notNull().defaultNow(),
    revokedAt: timestamp('revoked_at', { withTimezone: true }),
    error: text('error'),
  },
  (t) => ({
    recordingIdx: index('report_links_recording_idx').on(t.recordingId),
    orgIdx: index('report_links_org_idx').on(t.pawavoxOrgId),
  })
);

export const relayPublishes = pgTable(
  'relay_publishes',
  {
    id: varchar('id', { length: 26 }).primaryKey(),
    recordingId: varchar('recording_id', { length: 26 })
      .notNull()
      .references(() => recordings.id, { onDelete: 'cascade' }),
    relayUrl: text('relay_url').notNull(),
    eventId: varchar('event_id', { length: 64 }),
    publishedAt: timestamp('published_at', { withTimezone: true }),
    failedAt: timestamp('failed_at', { withTimezone: true }),
    error: text('error'),
    attempts: integer('attempts').notNull().default(0),
  },
  (t) => ({
    recordingIdx: index('relay_publishes_recording_idx').on(t.recordingId),
  })
);

