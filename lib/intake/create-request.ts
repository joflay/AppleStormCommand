import { randomUUID } from "node:crypto";

import { revalidatePath } from "next/cache";

import { withTransaction } from "@/lib/db/pool";
import {
  type IntakeAnalysis,
  type IntakeSubmission,
  neighborhoodZoneVerticesSchema,
} from "@/lib/domain/schemas";
import {
  isSupportedServiceAreaLocation,
  isSupportedServiceAreaZipCode,
  PEARLAND_SERVICE_AREA,
} from "@/lib/domain/service-area";
import {
  addCalendarDays,
  dateKeyInTimeZone,
  timeKeyInTimeZone,
} from "@/lib/domain/time";
import { getDatabaseEnvironment } from "@/lib/env";
import { geocodeExactAddress } from "@/lib/intake/address-geocoding";
import { matchAddressToNeighborhoodZone } from "@/lib/intake/neighborhood-match";
import {
  ACCEPTED_PHOTO_TYPES,
} from "@/lib/intake/photo-policy";
import { quotePostgresIdentifier } from "@/lib/utils";

export type ValidatedPhoto = {
  fileName: string;
  contentType: (typeof ACCEPTED_PHOTO_TYPES)[number];
  bytes: Buffer;
};

export type CreatedStormRequest = {
  id: string;
  confirmationNumber: string;
  analysis: IntakeAnalysis;
  stage: "intake_received" | "additional_information_needed";
};

function createConfirmationNumber(now: Date): string {
  const date = now.toISOString().slice(0, 10).replaceAll("-", "");
  const suffix = randomUUID().replaceAll("-", "").slice(0, 6).toUpperCase();
  return `ASC-${date}-${suffix}`;
}

function computePriorityScore(analysis: IntakeAnalysis): number {
  const base = {
    high: 760,
    standard: 480,
    low: 220,
  }[analysis.urgency];
  const leakAdjustment = analysis.activeLeak ? 40 : 0;
  const missingAdjustment = Math.min(
    analysis.missingInformation.length * 15,
    75,
  );

  return Math.max(
    0,
    Math.min(1_000, base + leakAdjustment - missingAdjustment),
  );
}

function assertServiceArea(submission: IntakeSubmission): void {
  const zipCode = submission.zipCode.slice(0, 5);

  if (!isSupportedServiceAreaLocation({
    city: submission.city,
    state: submission.state,
    zipCode,
  })) {
    throw new Error(
      "This prototype accepts addresses inside the active Pearland–Manvel neighborhood zones: Pearland ZIP code 77584 and Manvel ZIP code 77578.",
    );
  }
}

function assertAvailabilityHorizon(
  submission: IntakeSubmission,
  now: Date,
): void {
  const today = dateKeyInTimeZone(
    now,
    PEARLAND_SERVICE_AREA.timezone,
  );
  const allowedDates = new Set(
    [0, 1, 2].map((days) => addCalendarDays(today, days)),
  );

  for (const window of submission.availabilityWindows) {
    const startAt = new Date(window.startAt);
    const dateKey = dateKeyInTimeZone(
      startAt,
      PEARLAND_SERVICE_AREA.timezone,
    );

    if (!allowedDates.has(dateKey)) {
      throw new Error(
        "Inspection availability must be within the next three service-area calendar days.",
      );
    }

    if (startAt.getTime() <= now.getTime()) {
      throw new Error(
        "Inspection availability must begin in the future.",
      );
    }

    const startTime = timeKeyInTimeZone(
      startAt,
      PEARLAND_SERVICE_AREA.timezone,
    );
    const endTime = timeKeyInTimeZone(
      new Date(window.endAt),
      PEARLAND_SERVICE_AREA.timezone,
    );
    const endDateKey = dateKeyInTimeZone(
      new Date(window.endAt),
      PEARLAND_SERVICE_AREA.timezone,
    );

    if (
      startTime < "09:00" ||
      endTime > "17:00" ||
      endDateKey !== dateKey
    ) {
      throw new Error(
        "Inspection availability must be within the 9:00 AM–5:00 PM service window.",
      );
    }
  }
}

export async function createStormRequest(input: {
  submission: IntakeSubmission;
  analysis: IntakeAnalysis;
  analysisModel: string;
  photos: ValidatedPhoto[];
}): Promise<CreatedStormRequest> {
  assertServiceArea(input.submission);

  const now = new Date();
  assertAvailabilityHorizon(input.submission, now);
  const requestId = randomUUID();
  const confirmationNumber = createConfirmationNumber(now);
  const zipCode = input.submission.zipCode.slice(0, 5);

  if (!isSupportedServiceAreaZipCode(zipCode)) {
    throw new Error("The submitted ZIP code is outside the service area.");
  }

  const normalizedCity =
    PEARLAND_SERVICE_AREA.cities.find(
      (city) =>
        city.toLowerCase() === input.submission.city.trim().toLowerCase(),
    ) ?? PEARLAND_SERVICE_AREA.city;
  const geocoding = await geocodeExactAddress({
    streetAddress: input.submission.streetAddress,
    city: normalizedCity,
    state: PEARLAND_SERVICE_AREA.state,
    zipCode,
  });
  const essentialInformationComplete =
    input.analysis.missingInformation.length === 0;
  const stage = essentialInformationComplete
    ? "intake_received"
    : "additional_information_needed";
  const schema = quotePostgresIdentifier(
    getDatabaseEnvironment().DB_SCHEMA,
  );

  await withTransaction(async (client) => {
    const eventResult = await client.query<{ id: string; occurred_on: string }>(
      `
        SELECT id, occurred_on
        FROM ${schema}.storm_events
        WHERE status = 'active'
        ORDER BY created_at DESC
        LIMIT 1
        FOR SHARE
      `,
    );
    const event = eventResult.rows[0];

    if (!event) {
      throw new Error(
        "No active storm event exists. Run the PostgreSQL seed command.",
      );
    }

    const zoneResult = await client.query<{
      id: string;
      name: string;
      vertices: unknown;
    }>(
      `
        SELECT id, name, vertices
        FROM ${schema}.neighborhood_zones
        WHERE storm_event_id = $1
          AND active = true
        ORDER BY sort_order, name
        FOR SHARE
      `,
      [event.id],
    );

    if (zoneResult.rows.length === 0) {
      throw new Error(
        "No active neighborhood focus zones exist for the current storm event.",
      );
    }

    const location = matchAddressToNeighborhoodZone(
      geocoding.candidates,
      zoneResult.rows.map((zone) => ({
        id: zone.id,
        name: zone.name,
        vertices: neighborhoodZoneVerticesSchema.parse(zone.vertices),
      })),
    );
    const ownerResult = await client.query<{
      inspector_id: string;
      inspector_name: string;
    }>(
      `
        SELECT
          inspector.id AS inspector_id,
          inspector.full_name AS inspector_name
        FROM ${schema}.inspector_zone_assignments AS ownership
        INNER JOIN ${schema}.inspectors AS inspector
          ON inspector.id = ownership.inspector_id
         AND inspector.active = true
        WHERE ownership.neighborhood_zone_id = $1
          AND ownership.is_primary = true
        LIMIT 1
      `,
      [location.neighborhoodZoneId],
    );
    const owner = ownerResult.rows[0] ?? null;

    await client.query(
      `
        INSERT INTO ${schema}.storm_requests (
          id, confirmation_number, storm_event_id, full_name, phone, email,
          street_address, city, state, zip_code, neighborhood, latitude,
          longitude, property_type, availability_preference, storm_date, description,
          active_interior_water_intrusion, missing_or_displaced_shingles,
          tree_or_structural_impact, temporary_protection_installed,
          insurance_carrier, claim_status, claim_number,
          adjuster_appointment_at, preferred_communication, stage,
          priority_score, essential_information_complete, created_at,
          updated_at
        )
        VALUES (
          $1, $2, $3, $4, $5, $6,
          $7, $8, $9, $10, $11, $12,
          $13, $14, $15, $16, $17,
          $18, $19,
          $20, $21,
          $22, $23, $24,
          $25, $26, $27,
          $28, $29,
          $30, $30
        )
      `,
      [
        requestId,
        confirmationNumber,
        event.id,
        input.submission.fullName,
        input.submission.phone,
        input.submission.email,
        input.submission.streetAddress,
        normalizedCity,
        PEARLAND_SERVICE_AREA.state,
        zipCode,
        location.neighborhood,
        location.latitude,
        location.longitude,
        input.submission.propertyType,
        input.submission.availabilityPreference,
        event.occurred_on,
        input.submission.description,
        input.submission.activeInteriorWaterIntrusion,
        input.submission.missingOrDisplacedShingles,
        input.submission.treeOrStructuralImpact,
        input.submission.temporaryProtectionInstalled,
        input.submission.insuranceCarrier,
        input.submission.claimStatus,
        input.submission.claimNumber,
        null,
        input.submission.preferredCommunication,
        stage,
        computePriorityScore(input.analysis),
        essentialInformationComplete,
        now,
      ],
    );

    for (const window of input.submission.availabilityWindows) {
      await client.query(
        `
          INSERT INTO ${schema}.request_availability_windows (
            id, request_id, start_at, end_at, label
          )
          VALUES ($1, $2, $3, $4, $5)
        `,
        [randomUUID(), requestId, window.startAt, window.endAt, window.label],
      );
    }

    await client.query(
      `
        INSERT INTO ${schema}.request_analyses (
          id, request_id, source, model, summary, urgency, active_leak,
          recommended_next_action, estimated_inspection_minutes,
          required_capabilities, missing_information, validated_payload,
          confidence, is_current
        )
        VALUES (
          $1, $2, 'openai', $3, $4, $5, $6,
          $7, $8,
          $9, $10, $11,
          $12, true
        )
      `,
      [
        randomUUID(),
        requestId,
        input.analysisModel,
        input.analysis.summary,
        input.analysis.urgency,
        input.analysis.activeLeak,
        input.analysis.recommendedNextAction,
        input.analysis.estimatedInspectionMinutes,
        input.analysis.requiredCapabilities,
        input.analysis.missingInformation,
        JSON.stringify(input.analysis),
        input.analysis.confidence,
      ],
    );

    for (const photo of input.photos) {
      await client.query(
        `
          INSERT INTO ${schema}.request_photos (
            id, request_id, file_name, content_type, byte_size,
            content, alt_text
          )
          VALUES ($1, $2, $3, $4, $5, $6, $7)
        `,
        [
          randomUUID(),
          requestId,
          photo.fileName,
          photo.contentType,
          photo.bytes.length,
          photo.bytes,
          "Homeowner-uploaded storm-condition photo; not analyzed by AI.",
        ],
      );
    }

    const activity = [
      {
        type: "intake_received",
        title: "Storm request received",
        detail: `OpenStreetMap verified the address in ${location.neighborhood}. Homeowner submitted ${input.photos.length} photo${
          input.photos.length === 1 ? "" : "s"
        } and ${input.submission.availabilityWindows.length} availability window${
          input.submission.availabilityWindows.length === 1 ? "" : "s"
        }.`,
        actor: "Homeowner intake",
        metadata: {
          addressVerification: {
            provider: "nominatim",
            cacheHit: geocoding.cacheHit,
            neighborhoodZoneId: location.neighborhoodZoneId,
            placeId: location.placeId,
            osmType: location.osmType,
            osmId: location.osmId,
          },
        },
      },
      {
        type: "preliminary_triage_completed",
        title: "Preliminary AI triage completed",
        detail: `${input.analysis.urgency.replaceAll(
          "_",
          " ",
        )} urgency; manager review is required before an appointment is created.`,
        actor: "OpenAI intake analysis",
        metadata: {
          source: "openai",
          model: input.analysisModel,
        },
      },
      {
        type: owner
          ? "zone_owner_applied"
          : "zone_unstaffed",
        title: owner
          ? "Zone owner applied"
          : "Neighborhood zone is unstaffed",
        detail: owner
          ? `${owner.inspector_name} automatically owns this call because they are the primary inspector for ${location.neighborhood}.`
          : `This call belongs to ${location.neighborhood}; the zone needs a primary inspector before appointment planning.`,
        actor: "Zone routing",
        metadata: {
          neighborhoodZoneId: location.neighborhoodZoneId,
          ownerInspectorId: owner?.inspector_id ?? null,
        },
      },
    ];

    for (const event of activity) {
      await client.query(
        `
          INSERT INTO ${schema}.activity_events (
            id, request_id, event_type, title, detail, actor_name,
            metadata, occurred_at
          )
          VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
        `,
        [
          randomUUID(),
          requestId,
          event.type,
          event.title,
          event.detail,
          event.actor,
          JSON.stringify(event.metadata),
          now,
        ],
      );
    }
  });

  revalidatePath("/dashboard");

  return {
    id: requestId,
    confirmationNumber,
    analysis: input.analysis,
    stage,
  };
}
