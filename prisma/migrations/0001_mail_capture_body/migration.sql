-- SPDX-License-Identifier: AGPL-3.0-only
-- Copyright (c) 2026 Christex Foundation
-- Expand: optional body and template on resend_logs for staging mail capture.
ALTER TABLE "resend_logs" ADD COLUMN "body" TEXT;
ALTER TABLE "resend_logs" ADD COLUMN "template" TEXT;
