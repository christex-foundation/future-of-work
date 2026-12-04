-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "PaymentMethod" AS ENUM ('FIAT', 'CRYPTO');

-- CreateEnum
CREATE TYPE "PaymentStatus" AS ENUM ('RECORDED', 'CONFIRMED', 'VOIDED');

-- CreateEnum
CREATE TYPE "PaymentRecorderRole" AS ENUM ('BUSINESS_MEMBER', 'ADMIN');

-- CreateEnum
CREATE TYPE "SkillLevel" AS ENUM ('BASIC', 'INTERMEDIATE', 'ADVANCED');

-- CreateEnum
CREATE TYPE "SkillSource" AS ENUM ('SELF', 'COURSE', 'HUB_ENDORSED');

-- CreateEnum
CREATE TYPE "Stage" AS ENUM ('FOUNDATIONS', 'PRODUCTIVITY_EMPLOYABILITY', 'SPECIALISATION_JOB_LINKAGE');

-- CreateEnum
CREATE TYPE "LessonKind" AS ENUM ('TEXT', 'VIDEO', 'PDF');

-- CreateEnum
CREATE TYPE "CompletionSource" AS ENUM ('ONLINE', 'HUB_CSV');

-- CreateEnum
CREATE TYPE "QuizKind" AS ENUM ('PLACEMENT', 'STAGE', 'COURSE', 'PRACTICE');

-- CreateEnum
CREATE TYPE "CohortStatus" AS ENUM ('ACTIVE', 'LEFT');

-- CreateEnum
CREATE TYPE "Gender" AS ENUM ('FEMALE', 'MALE', 'OTHER', 'PREFER_NOT_TO_SAY');

-- CreateEnum
CREATE TYPE "ReportKind" AS ENUM ('LISTING', 'SPAM_DISPUTE', 'PERSON');

-- CreateEnum
CREATE TYPE "ReportStatus" AS ENUM ('OPEN', 'REVIEWING', 'RESOLVED', 'DISMISSED');

-- CreateEnum
CREATE TYPE "CreditEventType" AS ENUM ('SUBMISSION', 'SPAM_PENALTY', 'WIN_BONUS', 'MONTHLY_CREDIT', 'CREDIT_REFUND', 'SPAM_DISPUTE', 'REFERRAL_FIRST_SUBMISSION_BONUS_INVITEE', 'REFERRAL_FIRST_SUBMISSION_BONUS_INVITER', 'REFERRAL_INVITEE_WIN_BONUS_INVITER');

-- CreateEnum
CREATE TYPE "TalentRankingSkills" AS ENUM ('DEVELOPMENT', 'DESIGN', 'CONTENT', 'OTHER', 'ALL');

-- CreateEnum
CREATE TYPE "EmailType" AS ENUM ('BOUNTY_REVIEW', 'BOUNTY_DEADLINE', 'BOUNTY_DEADLINE_WEEK', 'BOUNTY_CLOSE_DEADLINE', 'BOUNTY_COMMITMENT_2DAYS', 'NO_VERIFICATION', 'NO_ACTIVITY', 'NO_REVIEW_SPONSOR_1', 'NO_REVIEW_SPONSOR_2', 'ROLLING_15_DAYS', 'ROLLING_30_DAYS', 'NEW_LISTING', 'ROLLING_UNPUBLISH', 'UNFILLED_PROFILE', 'WALLET_ANNOUNCEMENT', 'CREDITS_ANNOUNCEMENT', 'AUTO_GENERATE_ANNOUNCEMENT', 'REFERRAL_ANNOUNCEMENT', 'PRO_FEATURE_ANNOUNCEMENT', 'SPONSOR_ANNOUNCEMENT_150K', 'PASSKEY_DEPRECATION', 'EITHERWAY_FRONTIER_ANNOUNCEMENT');

-- CreateEnum
CREATE TYPE "Role" AS ENUM ('ADMIN', 'MEMBER');

-- CreateEnum
CREATE TYPE "Source" AS ENUM ('NATIVE', 'IMPORT');

-- CreateEnum
CREATE TYPE "AgentStatus" AS ENUM ('ACTIVE', 'REVOKED');

-- CreateEnum
CREATE TYPE "AgentAccess" AS ENUM ('HUMAN_ONLY', 'AGENT_ALLOWED', 'AGENT_ONLY');

-- CreateEnum
CREATE TYPE "ApplicationType" AS ENUM ('rolling', 'fixed');

-- CreateEnum
CREATE TYPE "status" AS ENUM ('OPEN', 'REVIEW', 'CLOSED', 'VERIFYING', 'VERIFY_FAIL');

-- CreateEnum
CREATE TYPE "BountyType" AS ENUM ('bounty', 'project');

-- CreateEnum
CREATE TYPE "CommentRefType" AS ENUM ('BOUNTY', 'SUBMISSION', 'POW');

-- CreateEnum
CREATE TYPE "CommentType" AS ENUM ('NORMAL', 'SUBMISSION', 'DEADLINE_EXTENSION', 'WINNER_ANNOUNCEMENT');

-- CreateEnum
CREATE TYPE "CompensationType" AS ENUM ('fixed', 'range', 'variable');

-- CreateEnum
CREATE TYPE "SubmissionLabels" AS ENUM ('Unreviewed', 'Reviewed', 'Shortlisted', 'Spam', 'Low_Quality', 'Mid_Quality', 'High_Quality', 'Pending', 'Inaccessible', 'Needs_Review');

-- CreateEnum
CREATE TYPE "TalentRankingTimeframe" AS ENUM ('THIS_YEAR', 'LAST_30_DAYS', 'LAST_7_DAYS', 'ALL_TIME');

-- CreateEnum
CREATE TYPE "SubmissionStatus" AS ENUM ('Pending', 'Approved', 'Rejected');

-- CreateTable
CREATE TABLE "bounties" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "description" TEXT,
    "deadline" TIMESTAMP(3),
    "commitment_date" TIMESTAMP(3),
    "eligibility" JSONB,
    "status" "status" NOT NULL DEFAULT 'OPEN',
    "token" TEXT,
    "reward_amount" DOUBLE PRECISION,
    "rewards" JSONB,
    "max_bonus_spots" INTEGER NOT NULL DEFAULT 0,
    "usd_value" DOUBLE PRECISION,
    "token_usd_at_publish" DOUBLE PRECISION,
    "sponsor_id" TEXT NOT NULL,
    "poc_id" TEXT NOT NULL,
    "source" "Source" NOT NULL DEFAULT 'NATIVE',
    "is_published" BOOLEAN NOT NULL DEFAULT false,
    "is_featured" BOOLEAN NOT NULL DEFAULT false,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "is_archived" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "application_link" TEXT,
    "skills" JSONB,
    "type" "BountyType" NOT NULL DEFAULT 'bounty',
    "requirements" TEXT,
    "is_winners_announced" BOOLEAN NOT NULL DEFAULT false,
    "template_id" TEXT,
    "region" TEXT NOT NULL DEFAULT 'Global',
    "poc_socials" TEXT,
    "application_type" "ApplicationType" NOT NULL DEFAULT 'fixed',
    "time_to_complete" TEXT,
    "references" JSONB,
    "referred_by" TEXT,
    "published_at" TIMESTAMP(3),
    "is_private" BOOLEAN NOT NULL DEFAULT false,
    "agent_access" "AgentAccess" NOT NULL DEFAULT 'HUMAN_ONLY',
    "compensation_type" "CompensationType" NOT NULL DEFAULT 'fixed',
    "max_reward_ask" DOUBLE PRECISION,
    "min_reward_ask" DOUBLE PRECISION,
    "language" TEXT,
    "should_send_email" BOOLEAN NOT NULL DEFAULT true,
    "is_fndn_paying" BOOLEAN NOT NULL DEFAULT false,
    "winners_announced_at" TIMESTAMP(3),
    "discord_message_ids" JSONB,
    "ai" JSONB,
    "published_by" TEXT,
    "x_weekly_thread" TEXT,
    "x_standalone_post" TEXT,
    "is_pro" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "bounties_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "bounties_templates" (
    "id" TEXT NOT NULL,
    "title" TEXT,
    "deadline" TIMESTAMP(3),
    "slug" TEXT,
    "description" TEXT,
    "color" TEXT,
    "emoji" TEXT,
    "is_featured" BOOLEAN NOT NULL DEFAULT false,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "is_archived" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "skills" JSONB,
    "type" "BountyType" NOT NULL DEFAULT 'bounty',
    "requirements" TEXT,
    "region" TEXT NOT NULL DEFAULT 'Global',
    "application_type" "ApplicationType" NOT NULL DEFAULT 'fixed',
    "status" "status" NOT NULL DEFAULT 'OPEN',
    "time_to_complete" TEXT,
    "token" TEXT,
    "references" JSONB,
    "referred_by" TEXT,
    "published_at" TIMESTAMP(3),
    "compensation_type" "CompensationType" NOT NULL DEFAULT 'fixed',
    "max_reward_ask" DOUBLE PRECISION,
    "min_reward_ask" DOUBLE PRECISION,
    "language" TEXT,
    "reward_amount" DOUBLE PRECISION,
    "rewards" JSONB,
    "max_bonus_spots" INTEGER NOT NULL DEFAULT 0,
    "usd_value" DOUBLE PRECISION,
    "sponsor_id" TEXT NOT NULL,
    "poc_id" TEXT NOT NULL,
    "poc_socials" TEXT,
    "source" "Source" NOT NULL DEFAULT 'NATIVE',
    "is_published" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "bounties_templates_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "token_metadata" (
    "id" TEXT NOT NULL,
    "token_name" VARCHAR(191) NOT NULL,
    "token_symbol" VARCHAR(64) NOT NULL,
    "mint_address" VARCHAR(191) NOT NULL,
    "icon" VARCHAR(2048) NOT NULL,
    "decimals" INTEGER NOT NULL,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "token_metadata_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "comment" (
    "id" TEXT NOT NULL,
    "message" VARCHAR(5000) NOT NULL,
    "author_id" TEXT NOT NULL,
    "ref_type" "CommentRefType" NOT NULL DEFAULT 'BOUNTY',
    "ref_id" TEXT NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "is_archived" BOOLEAN NOT NULL DEFAULT false,
    "is_pinned" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "reply_to_id" TEXT,
    "submission_id" TEXT,
    "type" "CommentType" NOT NULL DEFAULT 'NORMAL',

    CONSTRAINT "comment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "submission" (
    "id" TEXT NOT NULL,
    "link" VARCHAR(500),
    "tweet" VARCHAR(500),
    "status" "SubmissionStatus" NOT NULL DEFAULT 'Pending',
    "eligibility_answers" JSONB DEFAULT '[]',
    "user_id" TEXT NOT NULL,
    "agent_id" TEXT,
    "listing_id" TEXT NOT NULL,
    "is_winner" BOOLEAN NOT NULL DEFAULT false,
    "winner_position" INTEGER,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "is_archived" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "is_paid" BOOLEAN NOT NULL DEFAULT false,
    "other_info" TEXT,
    "ask" DOUBLE PRECISION,
    "telegram" TEXT,
    "label" "SubmissionLabels" NOT NULL DEFAULT 'Unreviewed',
    "reward_in_usd" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "og_image" TEXT,
    "notes" VARCHAR(10000),
    "ai" JSONB,

    CONSTRAINT "submission_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sponsors" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "logo" TEXT,
    "url" TEXT,
    "industry" TEXT NOT NULL,
    "twitter" TEXT,
    "bio" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "is_archived" BOOLEAN NOT NULL DEFAULT false,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "entity_name" TEXT,
    "socials" JSONB,
    "is_verified" BOOLEAN NOT NULL DEFAULT false,
    "is_caution" BOOLEAN NOT NULL DEFAULT false,
    "verification_info" JSONB,

    CONSTRAINT "sponsors_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "user" (
    "id" TEXT NOT NULL,
    "public_key" TEXT,
    "wallet_address" TEXT,
    "email" TEXT NOT NULL,
    "username" TEXT,
    "photo" TEXT,
    "first_name" VARCHAR(255),
    "last_name" VARCHAR(255),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "is_verified" BOOLEAN NOT NULL DEFAULT false,
    "role" TEXT NOT NULL DEFAULT 'USER',
    "is_talent_filled" BOOLEAN NOT NULL DEFAULT false,
    "interests" TEXT,
    "bio" TEXT,
    "twitter" TEXT,
    "discord" TEXT,
    "github" TEXT,
    "linkedin" TEXT,
    "website" TEXT,
    "telegram" TEXT,
    "community" TEXT,
    "experience" TEXT,
    "location" TEXT,
    "location_updated_at" TIMESTAMP(3),
    "crypto_experience" TEXT,
    "work_prefernce" TEXT,
    "current_employer" TEXT,
    "notifications" JSONB,
    "private" BOOLEAN NOT NULL DEFAULT false,
    "skills" JSONB,
    "current_sponsor_id" TEXT,
    "feature_modal_shown" BOOLEAN NOT NULL DEFAULT false,
    "surveys_shown" JSONB,
    "st_recommended" BOOLEAN NOT NULL DEFAULT false,
    "accepted_tos" BOOLEAN NOT NULL DEFAULT false,
    "consent_at" TIMESTAMP(3),
    "consent_version" TEXT,
    "is_blocked" BOOLEAN NOT NULL DEFAULT false,
    "privy_did" TEXT NOT NULL,
    "block_rationale" TEXT,
    "referral_code" TEXT,
    "referred_by_id" TEXT,
    "is_pro" BOOLEAN NOT NULL DEFAULT false,
    "is_agent" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "user_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "scouts" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "listing_id" TEXT NOT NULL,
    "dollars_earned" INTEGER NOT NULL,
    "score" DECIMAL(9,2) NOT NULL,
    "invited" BOOLEAN NOT NULL,
    "skills" JSONB NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "scouts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "agent" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "api_key_hash" TEXT NOT NULL,
    "api_key_prefix" TEXT NOT NULL,
    "claim_code_hash" TEXT NOT NULL,
    "claim_code_prefix" TEXT NOT NULL,
    "status" "AgentStatus" NOT NULL DEFAULT 'ACTIVE',
    "claimed_by_user_id" TEXT,
    "claimed_at" TIMESTAMP(3),
    "last_used_at" TIMESTAMP(3),
    "metadata" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "agent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "talent_rankings" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "skill" "TalentRankingSkills" NOT NULL DEFAULT 'ALL',
    "timeframe" "TalentRankingTimeframe" NOT NULL DEFAULT 'ALL_TIME',
    "rank" INTEGER NOT NULL,
    "submissions" INTEGER NOT NULL DEFAULT 0,
    "win_rate" INTEGER NOT NULL DEFAULT 0,
    "wins" INTEGER NOT NULL DEFAULT 0,
    "total_earned_in_usd" INTEGER NOT NULL,

    CONSTRAINT "talent_rankings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "pow" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "skills" JSONB,
    "link" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "sub_skills" JSONB,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "like" JSONB,
    "like_count" INTEGER NOT NULL DEFAULT 0,
    "og_image" TEXT,

    CONSTRAINT "pow_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "email_settings" (
    "id" SERIAL NOT NULL,
    "user_id" TEXT NOT NULL,
    "category" TEXT NOT NULL,

    CONSTRAINT "email_settings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "user_sponsors" (
    "user_id" TEXT NOT NULL,
    "sponsor_id" TEXT NOT NULL,
    "role" "Role" NOT NULL DEFAULT 'MEMBER',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "user_sponsors_pkey" PRIMARY KEY ("user_id","sponsor_id")
);

-- CreateTable
CREATE TABLE "user_invites" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "sender_id" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "sponsor_id" TEXT NOT NULL,
    "member_type" "Role" NOT NULL DEFAULT 'MEMBER',
    "token" TEXT NOT NULL,
    "expires" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "user_invites_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "email_logs" (
    "id" TEXT NOT NULL,
    "email" TEXT,
    "type" "EmailType" NOT NULL,
    "bounty_id" TEXT,
    "user_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "email_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "resend_logs" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "subject" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "resend_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "subscribe_bounty" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "bounty_id" TEXT NOT NULL,
    "is_archived" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "subscribe_bounty_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "unsubscribed_email" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "unsubscribed_email_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "blocked_email" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "reason" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "blocked_email_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "credit_ledger" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "submission_id" TEXT,
    "type" "CreditEventType" NOT NULL,
    "change" INTEGER NOT NULL,
    "effective_month" TIMESTAMP(3) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "decision" "SubmissionStatus",

    CONSTRAINT "credit_ledger_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "pro_perks" (
    "id" TEXT NOT NULL,
    "header" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "cta" TEXT NOT NULL,
    "cta_link" TEXT NOT NULL,
    "logo" TEXT NOT NULL,

    CONSTRAINT "pro_perks_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payment" (
    "id" TEXT NOT NULL,
    "submission_id" TEXT NOT NULL,
    "tranche" INTEGER NOT NULL DEFAULT 1,
    "amount" DECIMAL(24,9) NOT NULL,
    "currency" VARCHAR(32) NOT NULL,
    "method" "PaymentMethod" NOT NULL,
    "external_ref" VARCHAR(255),
    "recorded_by_id" TEXT NOT NULL,
    "recorded_by_role" "PaymentRecorderRole" NOT NULL,
    "recorded_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "status" "PaymentStatus" NOT NULL DEFAULT 'RECORDED',

    CONSTRAINT "payment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "hub" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "district" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "hub_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "skill" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "archived_at" TIMESTAMP(3),

    CONSTRAINT "skill_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "user_skill" (
    "user_id" TEXT NOT NULL,
    "skill_id" TEXT NOT NULL,
    "source" "SkillSource" NOT NULL,
    "course_id" TEXT,
    "endorsed_by_id" TEXT,
    "verified_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "user_skill_pkey" PRIMARY KEY ("user_id","skill_id")
);

-- CreateTable
CREATE TABLE "course" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "title" TEXT NOT NULL,
    "summary" TEXT NOT NULL,
    "stage" "Stage" NOT NULL,
    "level" "SkillLevel" NOT NULL,
    "locale" TEXT NOT NULL DEFAULT 'en',
    "min_attendance_days" INTEGER NOT NULL DEFAULT 0,
    "published" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "course_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "course_skill" (
    "course_id" TEXT NOT NULL,
    "skill_id" TEXT NOT NULL,

    CONSTRAINT "course_skill_pkey" PRIMARY KEY ("course_id","skill_id")
);

-- CreateTable
CREATE TABLE "lesson" (
    "id" TEXT NOT NULL,
    "course_id" TEXT NOT NULL,
    "position" INTEGER NOT NULL,
    "section" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "kind" "LessonKind" NOT NULL,
    "body_md" TEXT,
    "media_path" TEXT,
    "duration_sec" INTEGER,

    CONSTRAINT "lesson_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "quiz" (
    "id" TEXT NOT NULL,
    "course_id" TEXT NOT NULL,
    "kind" "QuizKind" NOT NULL DEFAULT 'COURSE',
    "pass_mark" INTEGER NOT NULL,
    "max_attempts" INTEGER NOT NULL DEFAULT 3,

    CONSTRAINT "quiz_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "question" (
    "id" TEXT NOT NULL,
    "quiz_id" TEXT NOT NULL,
    "position" INTEGER NOT NULL,
    "prompt" TEXT NOT NULL,
    "choices" JSONB NOT NULL,
    "correct_choice_id" TEXT NOT NULL,

    CONSTRAINT "question_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "enrolment" (
    "user_id" TEXT NOT NULL,
    "course_id" TEXT NOT NULL,
    "enrolled_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completed_at" TIMESTAMP(3),
    "completion_source" "CompletionSource",

    CONSTRAINT "enrolment_pkey" PRIMARY KEY ("user_id","course_id")
);

-- CreateTable
CREATE TABLE "lesson_progress" (
    "user_id" TEXT NOT NULL,
    "lesson_id" TEXT NOT NULL,
    "completed_at" TIMESTAMP(3) NOT NULL,
    "client_id" TEXT,
    "synced_at" TIMESTAMP(3),

    CONSTRAINT "lesson_progress_pkey" PRIMARY KEY ("user_id","lesson_id")
);

-- CreateTable
CREATE TABLE "quiz_attempt" (
    "id" TEXT NOT NULL,
    "client_id" TEXT,
    "user_id" TEXT NOT NULL,
    "quiz_id" TEXT NOT NULL,
    "answers" JSONB NOT NULL,
    "score" INTEGER NOT NULL,
    "passed" BOOLEAN NOT NULL,
    "over_limit" BOOLEAN NOT NULL DEFAULT false,
    "answered_at" TIMESTAMP(3) NOT NULL,
    "scored_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "quiz_attempt_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "certificate" (
    "id" TEXT NOT NULL,
    "serial" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "course_id" TEXT NOT NULL,
    "issued_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "revoked_at" TIMESTAMP(3),
    "revoked_reason" TEXT,

    CONSTRAINT "certificate_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "attendance" (
    "user_id" TEXT NOT NULL,
    "course_id" TEXT NOT NULL,
    "day" DATE NOT NULL,
    "hub_id" TEXT NOT NULL,
    "present" BOOLEAN NOT NULL,
    "recorded_by_id" TEXT NOT NULL,
    "recorded_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "attendance_pkey" PRIMARY KEY ("user_id","course_id","day")
);

-- CreateTable
CREATE TABLE "cohort_member" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "hub_id" TEXT NOT NULL,
    "district" TEXT NOT NULL,
    "age_band" TEXT NOT NULL,
    "gender" "Gender" NOT NULL,
    "disability_wgss" JSONB,
    "demographics_consent_at" TIMESTAMP(3),
    "status" "CohortStatus" NOT NULL DEFAULT 'ACTIVE',
    "joined_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "left_at" TIMESTAMP(3),

    CONSTRAINT "cohort_member_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "hub_staff" (
    "user_id" TEXT NOT NULL,
    "hub_id" TEXT NOT NULL,

    CONSTRAINT "hub_staff_pkey" PRIMARY KEY ("user_id","hub_id")
);

-- CreateTable
CREATE TABLE "course_staff" (
    "user_id" TEXT NOT NULL,
    "course_id" TEXT NOT NULL,

    CONSTRAINT "course_staff_pkey" PRIMARY KEY ("user_id","course_id")
);

-- CreateTable
CREATE TABLE "placement" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "sponsor_id" TEXT NOT NULL,
    "listing_id" TEXT NOT NULL,
    "recorded_by_id" TEXT NOT NULL,
    "hired_at" TIMESTAMP(3) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "placement_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "report" (
    "id" TEXT NOT NULL,
    "kind" "ReportKind" NOT NULL,
    "status" "ReportStatus" NOT NULL DEFAULT 'OPEN',
    "reporter_email" VARCHAR(255) NOT NULL,
    "user_id" TEXT,
    "target_user_id" TEXT,
    "listing_title" VARCHAR(255),
    "listing_url" VARCHAR(1024),
    "listing_type" VARCHAR(32),
    "submission_id" TEXT,
    "reason" VARCHAR(255),
    "details" TEXT,
    "resolved_by_id" TEXT,
    "resolved_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "report_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "audit_log" (
    "id" BIGSERIAL NOT NULL,
    "actor_id" TEXT,
    "action" TEXT NOT NULL,
    "entity" TEXT NOT NULL,
    "entity_id" TEXT NOT NULL,
    "meta" JSONB,
    "ip" TEXT,
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "audit_log_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "bounties_slug_key" ON "bounties"("slug");

-- CreateIndex
CREATE INDEX "bounties_id_slug_idx" ON "bounties"("id", "slug");

-- CreateIndex
CREATE INDEX "bounties_poc_id_idx" ON "bounties"("poc_id");

-- CreateIndex
CREATE INDEX "bounties_template_id_idx" ON "bounties"("template_id");

-- CreateIndex
CREATE INDEX "bounties_is_published_is_private_idx" ON "bounties"("is_published", "is_private");

-- CreateIndex
CREATE INDEX "bounties_deadline_updated_at_idx" ON "bounties"("deadline", "updated_at");

-- CreateIndex
CREATE INDEX "bounties_title_idx" ON "bounties"("title");

-- CreateIndex
CREATE INDEX "Bounties_deadline_asc_idx" ON "bounties"("deadline" ASC);

-- CreateIndex
CREATE INDEX "Bounties_deadline_desc_idx" ON "bounties"("deadline" DESC);

-- CreateIndex
CREATE INDEX "bounties_winners_announced_at_idx" ON "bounties"("winners_announced_at" DESC);

-- CreateIndex
CREATE INDEX "bounties_is_featured_idx" ON "bounties"("is_featured" DESC);

-- CreateIndex
CREATE INDEX "bounties_is_published_is_active_is_archived_status_idx" ON "bounties"("is_published", "is_active", "is_archived", "status");

-- CreateIndex
CREATE INDEX "bounties_is_published_is_active_is_archived_is_private_stat_idx" ON "bounties"("is_published", "is_active", "is_archived", "is_private", "status");

-- CreateIndex
CREATE INDEX "bounties_sponsor_id_is_archived_is_published_is_active_idx" ON "bounties"("sponsor_id", "is_archived", "is_published", "is_active");

-- CreateIndex
CREATE INDEX "bounties_compensation_type_usd_value_idx" ON "bounties"("compensation_type", "usd_value");

-- CreateIndex
CREATE INDEX "bounties_compensation_type_max_reward_ask_idx" ON "bounties"("compensation_type", "max_reward_ask");

-- CreateIndex
CREATE INDEX "bounties_is_winners_announced_is_published_status_idx" ON "bounties"("is_winners_announced", "is_published", "status");

-- CreateIndex
CREATE INDEX "bounties_region_is_published_status_idx" ON "bounties"("region", "is_published", "status");

-- CreateIndex
CREATE INDEX "bounties_is_published_is_active_is_archived_is_private_type_idx" ON "bounties"("is_published", "is_active", "is_archived", "is_private", "type");

-- CreateIndex
CREATE INDEX "bounties_deadline_is_winners_announced_idx" ON "bounties"("deadline", "is_winners_announced");

-- CreateIndex
CREATE INDEX "bounties_usd_value_max_reward_ask_idx" ON "bounties"("usd_value", "max_reward_ask");

-- CreateIndex
CREATE INDEX "bounties_region_is_published_is_active_idx" ON "bounties"("region", "is_published", "is_active");

-- CreateIndex
CREATE INDEX "bounties_sponsor_id_is_published_is_active_idx" ON "bounties"("sponsor_id", "is_published", "is_active");

-- CreateIndex
CREATE INDEX "bounties_is_featured_deadline_idx" ON "bounties"("is_featured", "deadline");

-- CreateIndex
CREATE INDEX "bounties_created_at_is_published_idx" ON "bounties"("created_at", "is_published");

-- CreateIndex
CREATE INDEX "bounties_winners_announced_at_is_winners_announced_idx" ON "bounties"("winners_announced_at", "is_winners_announced");

-- CreateIndex
CREATE INDEX "bounties_language_compensation_type_idx" ON "bounties"("language", "compensation_type");

-- CreateIndex
CREATE INDEX "bounties_type_is_published_is_active_is_archived_idx" ON "bounties"("type", "is_published", "is_active", "is_archived");

-- CreateIndex
CREATE INDEX "bounties_region_type_is_published_is_active_idx" ON "bounties"("region", "type", "is_published", "is_active");

-- CreateIndex
CREATE INDEX "bounties_deadline_is_winners_announced_type_idx" ON "bounties"("deadline", "is_winners_announced", "type");

-- CreateIndex
CREATE INDEX "bounties_templates_is_active_is_archived_type_idx" ON "bounties_templates"("is_active", "is_archived", "type");

-- CreateIndex
CREATE INDEX "bounties_templates_poc_id_idx" ON "bounties_templates"("poc_id");

-- CreateIndex
CREATE INDEX "bounties_templates_sponsor_id_idx" ON "bounties_templates"("sponsor_id");

-- CreateIndex
CREATE INDEX "bounties_templates_type_idx" ON "bounties_templates"("type");

-- CreateIndex
CREATE UNIQUE INDEX "token_metadata_token_symbol_key" ON "token_metadata"("token_symbol");

-- CreateIndex
CREATE UNIQUE INDEX "token_metadata_mint_address_key" ON "token_metadata"("mint_address");

-- CreateIndex
CREATE INDEX "token_metadata_is_active_sort_order_idx" ON "token_metadata"("is_active", "sort_order");

-- CreateIndex
CREATE INDEX "token_metadata_sort_order_idx" ON "token_metadata"("sort_order");

-- CreateIndex
CREATE INDEX "comment_id_ref_id_idx" ON "comment"("id", "ref_id");

-- CreateIndex
CREATE INDEX "comment_author_id_idx" ON "comment"("author_id");

-- CreateIndex
CREATE INDEX "comment_reply_to_id_idx" ON "comment"("reply_to_id");

-- CreateIndex
CREATE INDEX "comment_ref_id_is_active_is_archived_type_idx" ON "comment"("ref_id", "is_active", "is_archived", "type");

-- CreateIndex
CREATE INDEX "comment_ref_id_is_active_is_archived_reply_to_id_idx" ON "comment"("ref_id", "is_active", "is_archived", "reply_to_id");

-- CreateIndex
CREATE INDEX "comment_ref_type_type_idx" ON "comment"("ref_type", "type");

-- CreateIndex
CREATE INDEX "comment_updated_at_idx" ON "comment"("updated_at" DESC);

-- CreateIndex
CREATE INDEX "comment_ref_id_is_pinned_idx" ON "comment"("ref_id", "is_pinned");

-- CreateIndex
CREATE INDEX "submission_id_listing_id_idx" ON "submission"("id", "listing_id");

-- CreateIndex
CREATE INDEX "submission_is_winner_idx" ON "submission"("is_winner");

-- CreateIndex
CREATE INDEX "submission_created_at_is_winner_idx" ON "submission"("created_at", "is_winner");

-- CreateIndex
CREATE INDEX "submission_created_at_listing_id_idx" ON "submission"("created_at", "listing_id");

-- CreateIndex
CREATE INDEX "submission_listing_id_is_active_is_archived_idx" ON "submission"("listing_id", "is_active", "is_archived");

-- CreateIndex
CREATE INDEX "submission_listing_id_user_id_is_active_is_archived_idx" ON "submission"("listing_id", "user_id", "is_active", "is_archived");

-- CreateIndex
CREATE INDEX "submission_listing_id_is_winner_is_active_is_archived_idx" ON "submission"("listing_id", "is_winner", "is_active", "is_archived");

-- CreateIndex
CREATE INDEX "submission_user_id_listing_id_created_at_idx" ON "submission"("user_id", "listing_id", "created_at");

-- CreateIndex
CREATE INDEX "submission_user_id_is_winner_idx" ON "submission"("user_id", "is_winner");

-- CreateIndex
CREATE INDEX "submission_created_at_idx" ON "submission"("created_at" DESC);

-- CreateIndex
CREATE INDEX "submission_agent_id_idx" ON "submission"("agent_id");

-- CreateIndex
CREATE UNIQUE INDEX "sponsors_name_key" ON "sponsors"("name");

-- CreateIndex
CREATE UNIQUE INDEX "sponsors_slug_key" ON "sponsors"("slug");

-- CreateIndex
CREATE INDEX "sponsors_id_slug_idx" ON "sponsors"("id", "slug");

-- CreateIndex
CREATE INDEX "sponsors_is_verified_idx" ON "sponsors"("is_verified");

-- CreateIndex
CREATE INDEX "sponsors_is_caution_is_verified_idx" ON "sponsors"("is_caution", "is_verified");

-- CreateIndex
CREATE INDEX "sponsors_is_active_is_archived_idx" ON "sponsors"("is_active", "is_archived");

-- CreateIndex
CREATE UNIQUE INDEX "user_email_key" ON "user"("email");

-- CreateIndex
CREATE UNIQUE INDEX "user_username_key" ON "user"("username");

-- CreateIndex
CREATE UNIQUE INDEX "user_privy_did_key" ON "user"("privy_did");

-- CreateIndex
CREATE UNIQUE INDEX "user_referral_code_key" ON "user"("referral_code");

-- CreateIndex
CREATE INDEX "user_current_sponsor_id_idx" ON "user"("current_sponsor_id");

-- CreateIndex
CREATE INDEX "user_email_idx" ON "user"("email");

-- CreateIndex
CREATE INDEX "user_username_idx" ON "user"("username");

-- CreateIndex
CREATE INDEX "user_first_name_idx" ON "user"("first_name");

-- CreateIndex
CREATE INDEX "user_last_name_idx" ON "user"("last_name");

-- CreateIndex
CREATE INDEX "user_location_idx" ON "user"("location");

-- CreateIndex
CREATE INDEX "user_referred_by_id_idx" ON "user"("referred_by_id");

-- CreateIndex
CREATE INDEX "scouts_listing_id_invited_idx" ON "scouts"("listing_id", "invited");

-- CreateIndex
CREATE INDEX "scouts_listing_id_score_idx" ON "scouts"("listing_id", "score" DESC);

-- CreateIndex
CREATE INDEX "scouts_user_id_listing_id_invited_idx" ON "scouts"("user_id", "listing_id", "invited");

-- CreateIndex
CREATE INDEX "scouts_score_idx" ON "scouts"("score" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "scouts_user_id_listing_id_key" ON "scouts"("user_id", "listing_id");

-- CreateIndex
CREATE UNIQUE INDEX "agent_user_id_key" ON "agent"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "agent_api_key_hash_key" ON "agent"("api_key_hash");

-- CreateIndex
CREATE UNIQUE INDEX "agent_claim_code_hash_key" ON "agent"("claim_code_hash");

-- CreateIndex
CREATE INDEX "agent_user_id_idx" ON "agent"("user_id");

-- CreateIndex
CREATE INDEX "agent_claimed_by_user_id_idx" ON "agent"("claimed_by_user_id");

-- CreateIndex
CREATE INDEX "agent_status_idx" ON "agent"("status");

-- CreateIndex
CREATE INDEX "talent_rankings_skill_timeframe_rank_idx" ON "talent_rankings"("skill", "timeframe", "rank" ASC);

-- CreateIndex
CREATE INDEX "talent_rankings_total_earned_in_usd_idx" ON "talent_rankings"("total_earned_in_usd" DESC);

-- CreateIndex
CREATE INDEX "talent_rankings_rank_idx" ON "talent_rankings"("rank" ASC);

-- CreateIndex
CREATE INDEX "talent_rankings_win_rate_idx" ON "talent_rankings"("win_rate" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "talent_rankings_user_id_skill_timeframe_key" ON "talent_rankings"("user_id", "skill", "timeframe");

-- CreateIndex
CREATE INDEX "pow_created_at_idx" ON "pow"("created_at");

-- CreateIndex
CREATE INDEX "pow_like_count_idx" ON "pow"("like_count");

-- CreateIndex
CREATE INDEX "pow_like_count_created_at_idx" ON "pow"("like_count" DESC, "created_at" DESC);

-- CreateIndex
CREATE INDEX "pow_user_id_created_at_idx" ON "pow"("user_id", "created_at" DESC);

-- CreateIndex
CREATE INDEX "pow_user_id_id_idx" ON "pow"("user_id", "id");

-- CreateIndex
CREATE INDEX "email_settings_user_id_category_idx" ON "email_settings"("user_id", "category");

-- CreateIndex
CREATE INDEX "email_settings_category_idx" ON "email_settings"("category");

-- CreateIndex
CREATE INDEX "user_sponsors_sponsor_id_idx" ON "user_sponsors"("sponsor_id");

-- CreateIndex
CREATE UNIQUE INDEX "user_invites_token_key" ON "user_invites"("token");

-- CreateIndex
CREATE INDEX "user_invites_sender_id_idx" ON "user_invites"("sender_id");

-- CreateIndex
CREATE INDEX "user_invites_sponsor_id_idx" ON "user_invites"("sponsor_id");

-- CreateIndex
CREATE INDEX "email_logs_bounty_id_type_idx" ON "email_logs"("bounty_id", "type");

-- CreateIndex
CREATE INDEX "email_logs_user_id_type_idx" ON "email_logs"("user_id", "type");

-- CreateIndex
CREATE INDEX "email_logs_type_created_at_idx" ON "email_logs"("type", "created_at" DESC);

-- CreateIndex
CREATE INDEX "email_logs_email_type_idx" ON "email_logs"("email", "type");

-- CreateIndex
CREATE INDEX "resend_logs_email_created_at_idx" ON "resend_logs"("email", "created_at" DESC);

-- CreateIndex
CREATE INDEX "resend_logs_created_at_idx" ON "resend_logs"("created_at" DESC);

-- CreateIndex
CREATE INDEX "resend_logs_status_idx" ON "resend_logs"("status");

-- CreateIndex
CREATE INDEX "resend_logs_email_status_idx" ON "resend_logs"("email", "status");

-- CreateIndex
CREATE INDEX "subscribe_bounty_bounty_id_is_archived_idx" ON "subscribe_bounty"("bounty_id", "is_archived");

-- CreateIndex
CREATE INDEX "subscribe_bounty_user_id_is_archived_idx" ON "subscribe_bounty"("user_id", "is_archived");

-- CreateIndex
CREATE UNIQUE INDEX "subscribe_bounty_user_id_bounty_id_key" ON "subscribe_bounty"("user_id", "bounty_id");

-- CreateIndex
CREATE UNIQUE INDEX "unsubscribed_email_email_key" ON "unsubscribed_email"("email");

-- CreateIndex
CREATE UNIQUE INDEX "blocked_email_email_key" ON "blocked_email"("email");

-- CreateIndex
CREATE INDEX "credit_ledger_user_id_idx" ON "credit_ledger"("user_id");

-- CreateIndex
CREATE INDEX "credit_ledger_submission_id_idx" ON "credit_ledger"("submission_id");

-- CreateIndex
CREATE INDEX "credit_ledger_effective_month_idx" ON "credit_ledger"("effective_month");

-- CreateIndex
CREATE INDEX "payment_submission_id_tranche_idx" ON "payment"("submission_id", "tranche");

-- CreateIndex
CREATE INDEX "payment_recorded_by_id_idx" ON "payment"("recorded_by_id");

-- CreateIndex
CREATE UNIQUE INDEX "payment_external_ref_key" ON "payment"("external_ref");

-- CreateIndex
CREATE UNIQUE INDEX "hub_slug_key" ON "hub"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "skill_slug_key" ON "skill"("slug");

-- CreateIndex
CREATE INDEX "user_skill_skill_id_idx" ON "user_skill"("skill_id");

-- CreateIndex
CREATE INDEX "user_skill_course_id_idx" ON "user_skill"("course_id");

-- CreateIndex
CREATE INDEX "user_skill_endorsed_by_id_idx" ON "user_skill"("endorsed_by_id");

-- CreateIndex
CREATE UNIQUE INDEX "course_slug_key" ON "course"("slug");

-- CreateIndex
CREATE INDEX "course_skill_skill_id_idx" ON "course_skill"("skill_id");

-- CreateIndex
CREATE UNIQUE INDEX "lesson_course_id_position_key" ON "lesson"("course_id", "position");

-- CreateIndex
CREATE INDEX "quiz_course_id_idx" ON "quiz"("course_id");

-- CreateIndex
CREATE UNIQUE INDEX "question_quiz_id_position_key" ON "question"("quiz_id", "position");

-- CreateIndex
CREATE INDEX "enrolment_course_id_completed_at_idx" ON "enrolment"("course_id", "completed_at");

-- CreateIndex
CREATE UNIQUE INDEX "lesson_progress_client_id_key" ON "lesson_progress"("client_id");

-- CreateIndex
CREATE INDEX "lesson_progress_lesson_id_idx" ON "lesson_progress"("lesson_id");

-- CreateIndex
CREATE UNIQUE INDEX "quiz_attempt_client_id_key" ON "quiz_attempt"("client_id");

-- CreateIndex
CREATE INDEX "quiz_attempt_user_id_quiz_id_idx" ON "quiz_attempt"("user_id", "quiz_id");

-- CreateIndex
CREATE INDEX "quiz_attempt_quiz_id_idx" ON "quiz_attempt"("quiz_id");

-- CreateIndex
CREATE UNIQUE INDEX "certificate_serial_key" ON "certificate"("serial");

-- CreateIndex
CREATE INDEX "certificate_course_id_idx" ON "certificate"("course_id");

-- CreateIndex
CREATE UNIQUE INDEX "certificate_user_id_course_id_key" ON "certificate"("user_id", "course_id");

-- CreateIndex
CREATE INDEX "attendance_hub_id_day_idx" ON "attendance"("hub_id", "day");

-- CreateIndex
CREATE INDEX "attendance_course_id_idx" ON "attendance"("course_id");

-- CreateIndex
CREATE INDEX "attendance_recorded_by_id_idx" ON "attendance"("recorded_by_id");

-- CreateIndex
CREATE UNIQUE INDEX "cohort_member_user_id_key" ON "cohort_member"("user_id");

-- CreateIndex
CREATE INDEX "cohort_member_hub_id_idx" ON "cohort_member"("hub_id");

-- CreateIndex
CREATE INDEX "hub_staff_hub_id_idx" ON "hub_staff"("hub_id");

-- CreateIndex
CREATE INDEX "course_staff_course_id_idx" ON "course_staff"("course_id");

-- CreateIndex
CREATE INDEX "placement_user_id_idx" ON "placement"("user_id");

-- CreateIndex
CREATE INDEX "placement_sponsor_id_idx" ON "placement"("sponsor_id");

-- CreateIndex
CREATE INDEX "placement_listing_id_idx" ON "placement"("listing_id");

-- CreateIndex
CREATE INDEX "placement_recorded_by_id_idx" ON "placement"("recorded_by_id");

-- CreateIndex
CREATE INDEX "report_kind_status_idx" ON "report"("kind", "status");

-- CreateIndex
CREATE INDEX "report_created_at_idx" ON "report"("created_at");

-- CreateIndex
CREATE INDEX "report_user_id_idx" ON "report"("user_id");

-- CreateIndex
CREATE INDEX "report_target_user_id_idx" ON "report"("target_user_id");

-- CreateIndex
CREATE INDEX "report_submission_id_idx" ON "report"("submission_id");

-- CreateIndex
CREATE INDEX "report_resolved_by_id_idx" ON "report"("resolved_by_id");

-- CreateIndex
CREATE INDEX "audit_log_entity_entity_id_idx" ON "audit_log"("entity", "entity_id");

-- CreateIndex
CREATE INDEX "audit_log_actor_id_at_idx" ON "audit_log"("actor_id", "at");

-- AddForeignKey
ALTER TABLE "bounties" ADD CONSTRAINT "bounties_template_id_fkey" FOREIGN KEY ("template_id") REFERENCES "bounties_templates"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "bounties" ADD CONSTRAINT "bounties_sponsor_id_fkey" FOREIGN KEY ("sponsor_id") REFERENCES "sponsors"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "bounties" ADD CONSTRAINT "bounties_poc_id_fkey" FOREIGN KEY ("poc_id") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "bounties_templates" ADD CONSTRAINT "bounties_templates_sponsor_id_fkey" FOREIGN KEY ("sponsor_id") REFERENCES "sponsors"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "bounties_templates" ADD CONSTRAINT "bounties_templates_poc_id_fkey" FOREIGN KEY ("poc_id") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "comment" ADD CONSTRAINT "comment_author_id_fkey" FOREIGN KEY ("author_id") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "comment" ADD CONSTRAINT "comment_reply_to_id_fkey" FOREIGN KEY ("reply_to_id") REFERENCES "comment"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "submission" ADD CONSTRAINT "submission_listing_id_fkey" FOREIGN KEY ("listing_id") REFERENCES "bounties"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "submission" ADD CONSTRAINT "submission_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "submission" ADD CONSTRAINT "submission_agent_id_fkey" FOREIGN KEY ("agent_id") REFERENCES "agent"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user" ADD CONSTRAINT "user_current_sponsor_id_fkey" FOREIGN KEY ("current_sponsor_id") REFERENCES "sponsors"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user" ADD CONSTRAINT "user_referred_by_id_fkey" FOREIGN KEY ("referred_by_id") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "scouts" ADD CONSTRAINT "scouts_listing_id_fkey" FOREIGN KEY ("listing_id") REFERENCES "bounties"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "scouts" ADD CONSTRAINT "scouts_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "agent" ADD CONSTRAINT "agent_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "agent" ADD CONSTRAINT "agent_claimed_by_user_id_fkey" FOREIGN KEY ("claimed_by_user_id") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "talent_rankings" ADD CONSTRAINT "talent_rankings_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pow" ADD CONSTRAINT "pow_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "email_settings" ADD CONSTRAINT "email_settings_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_sponsors" ADD CONSTRAINT "user_sponsors_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_sponsors" ADD CONSTRAINT "user_sponsors_sponsor_id_fkey" FOREIGN KEY ("sponsor_id") REFERENCES "sponsors"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_invites" ADD CONSTRAINT "user_invites_sender_id_fkey" FOREIGN KEY ("sender_id") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_invites" ADD CONSTRAINT "user_invites_sponsor_id_fkey" FOREIGN KEY ("sponsor_id") REFERENCES "sponsors"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "email_logs" ADD CONSTRAINT "email_logs_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "subscribe_bounty" ADD CONSTRAINT "subscribe_bounty_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "subscribe_bounty" ADD CONSTRAINT "subscribe_bounty_bounty_id_fkey" FOREIGN KEY ("bounty_id") REFERENCES "bounties"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "credit_ledger" ADD CONSTRAINT "credit_ledger_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "credit_ledger" ADD CONSTRAINT "credit_ledger_submission_id_fkey" FOREIGN KEY ("submission_id") REFERENCES "submission"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payment" ADD CONSTRAINT "payment_submission_id_fkey" FOREIGN KEY ("submission_id") REFERENCES "submission"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payment" ADD CONSTRAINT "payment_recorded_by_id_fkey" FOREIGN KEY ("recorded_by_id") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_skill" ADD CONSTRAINT "user_skill_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_skill" ADD CONSTRAINT "user_skill_skill_id_fkey" FOREIGN KEY ("skill_id") REFERENCES "skill"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_skill" ADD CONSTRAINT "user_skill_course_id_fkey" FOREIGN KEY ("course_id") REFERENCES "course"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_skill" ADD CONSTRAINT "user_skill_endorsed_by_id_fkey" FOREIGN KEY ("endorsed_by_id") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "course_skill" ADD CONSTRAINT "course_skill_course_id_fkey" FOREIGN KEY ("course_id") REFERENCES "course"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "course_skill" ADD CONSTRAINT "course_skill_skill_id_fkey" FOREIGN KEY ("skill_id") REFERENCES "skill"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lesson" ADD CONSTRAINT "lesson_course_id_fkey" FOREIGN KEY ("course_id") REFERENCES "course"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "quiz" ADD CONSTRAINT "quiz_course_id_fkey" FOREIGN KEY ("course_id") REFERENCES "course"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "question" ADD CONSTRAINT "question_quiz_id_fkey" FOREIGN KEY ("quiz_id") REFERENCES "quiz"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "enrolment" ADD CONSTRAINT "enrolment_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "enrolment" ADD CONSTRAINT "enrolment_course_id_fkey" FOREIGN KEY ("course_id") REFERENCES "course"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lesson_progress" ADD CONSTRAINT "lesson_progress_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lesson_progress" ADD CONSTRAINT "lesson_progress_lesson_id_fkey" FOREIGN KEY ("lesson_id") REFERENCES "lesson"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "quiz_attempt" ADD CONSTRAINT "quiz_attempt_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "quiz_attempt" ADD CONSTRAINT "quiz_attempt_quiz_id_fkey" FOREIGN KEY ("quiz_id") REFERENCES "quiz"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "certificate" ADD CONSTRAINT "certificate_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "certificate" ADD CONSTRAINT "certificate_course_id_fkey" FOREIGN KEY ("course_id") REFERENCES "course"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendance" ADD CONSTRAINT "attendance_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendance" ADD CONSTRAINT "attendance_hub_id_fkey" FOREIGN KEY ("hub_id") REFERENCES "hub"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendance" ADD CONSTRAINT "attendance_course_id_fkey" FOREIGN KEY ("course_id") REFERENCES "course"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendance" ADD CONSTRAINT "attendance_recorded_by_id_fkey" FOREIGN KEY ("recorded_by_id") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cohort_member" ADD CONSTRAINT "cohort_member_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cohort_member" ADD CONSTRAINT "cohort_member_hub_id_fkey" FOREIGN KEY ("hub_id") REFERENCES "hub"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hub_staff" ADD CONSTRAINT "hub_staff_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hub_staff" ADD CONSTRAINT "hub_staff_hub_id_fkey" FOREIGN KEY ("hub_id") REFERENCES "hub"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "course_staff" ADD CONSTRAINT "course_staff_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "course_staff" ADD CONSTRAINT "course_staff_course_id_fkey" FOREIGN KEY ("course_id") REFERENCES "course"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "placement" ADD CONSTRAINT "placement_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "placement" ADD CONSTRAINT "placement_sponsor_id_fkey" FOREIGN KEY ("sponsor_id") REFERENCES "sponsors"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "placement" ADD CONSTRAINT "placement_listing_id_fkey" FOREIGN KEY ("listing_id") REFERENCES "bounties"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "placement" ADD CONSTRAINT "placement_recorded_by_id_fkey" FOREIGN KEY ("recorded_by_id") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "report" ADD CONSTRAINT "report_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "report" ADD CONSTRAINT "report_target_user_id_fkey" FOREIGN KEY ("target_user_id") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "report" ADD CONSTRAINT "report_submission_id_fkey" FOREIGN KEY ("submission_id") REFERENCES "submission"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "report" ADD CONSTRAINT "report_resolved_by_id_fkey" FOREIGN KEY ("resolved_by_id") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "audit_log" ADD CONSTRAINT "audit_log_actor_id_fkey" FOREIGN KEY ("actor_id") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- Lower-case CHECKs on unique text keys (ADR-0032). Stored lower-cased and checked at the boundary.
ALTER TABLE "user" ADD CONSTRAINT "user_email_lower_chk" CHECK ("email" = lower("email"));
ALTER TABLE "user" ADD CONSTRAINT "user_username_lower_chk" CHECK ("username" IS NULL OR "username" = lower("username"));
ALTER TABLE "user" ADD CONSTRAINT "user_referral_code_lower_chk" CHECK ("referral_code" IS NULL OR "referral_code" = lower("referral_code"));
ALTER TABLE "sponsors" ADD CONSTRAINT "sponsors_slug_lower_chk" CHECK ("slug" = lower("slug"));
ALTER TABLE "bounties" ADD CONSTRAINT "bounties_slug_lower_chk" CHECK ("slug" = lower("slug"));
ALTER TABLE "bounties_templates" ADD CONSTRAINT "bounties_templates_slug_lower_chk" CHECK ("slug" IS NULL OR "slug" = lower("slug"));
ALTER TABLE "hub" ADD CONSTRAINT "hub_slug_lower_chk" CHECK ("slug" = lower("slug"));
ALTER TABLE "skill" ADD CONSTRAINT "skill_slug_lower_chk" CHECK ("slug" = lower("slug"));
ALTER TABLE "course" ADD CONSTRAINT "course_slug_lower_chk" CHECK ("slug" = lower("slug"));
