-- InclusionReport view (ADR-0016, ADR-0032).
-- The only reporting reader of disability_wgss. No name, email, phone or national id.
-- Washington Group Short Set: 1 (no difficulty) .. 4 (cannot do at all).
-- A domain flag is "a lot of difficulty" or worse (>= 3). pwd = any domain flag.
-- NULL means "not answered" and is never counted as "no".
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
