-- Ported to Postgres. The live definition is
-- prisma/migrations/0001_inclusion_report_view/migration.sql (ADR-0016, ADR-0032).
-- Points at CohortMember. Exposes no name, email, phone or national id.
CREATE OR REPLACE VIEW "InclusionReport" AS
SELECT
  cm."user_id"  AS "userId",
  cm."hub_id"   AS "hubId",
  cm."district" AS district,
  cm."gender"   AS gender,
  (cm."disability_wgss"->>'seeing')::int        >= 3 AS "seeingFlag",
  (cm."disability_wgss"->>'hearing')::int       >= 3 AS "hearingFlag",
  (cm."disability_wgss"->>'mobility')::int      >= 3 AS "mobilityFlag",
  (cm."disability_wgss"->>'cognition')::int     >= 3 AS "cognitionFlag",
  (cm."disability_wgss"->>'selfCare')::int      >= 3 AS "selfCareFlag",
  (cm."disability_wgss"->>'communication')::int >= 3 AS "communicationFlag",
  CASE
    WHEN cm."disability_wgss" IS NULL THEN NULL
    WHEN GREATEST(
      COALESCE((cm."disability_wgss"->>'seeing')::int, 0),
      COALESCE((cm."disability_wgss"->>'hearing')::int, 0),
      COALESCE((cm."disability_wgss"->>'mobility')::int, 0),
      COALESCE((cm."disability_wgss"->>'cognition')::int, 0),
      COALESCE((cm."disability_wgss"->>'selfCare')::int, 0),
      COALESCE((cm."disability_wgss"->>'communication')::int, 0)
    ) >= 3 THEN TRUE
    ELSE FALSE
  END AS pwd
FROM "cohort_member" cm
WHERE cm."demographics_consent_at" IS NOT NULL;
