-- Forgets the introductory claims left behind by forgetting a deleted profile's address before claims went with it.
-- A claim is made for each of a profile's identities at once, the same service at the same moment, and every profile
-- has an address: so a claim among which no address is known any more is what is left of a profile whose address an
-- admin forgot. Its sign-in accounts' claims went unforgotten, and kept the person from claiming the offer again.
DELETE FROM "introductory_claims" AS "claim"
WHERE NOT EXISTS (
  SELECT 1
  FROM "introductory_claims" AS "made"
  JOIN "known_identities" AS "known" ON "known"."hash" = "made"."hash"
  WHERE "made"."service_id" = "claim"."service_id"
    AND "made"."claimed_at" = "claim"."claimed_at"
    AND "known"."kind" = 'email'
);
