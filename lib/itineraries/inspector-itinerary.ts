import { z } from "zod";

import { queryDatabase } from "@/lib/db/pool";
import type {
  ClaimStatus,
  PropertyType,
  Urgency,
} from "@/lib/domain/schemas";
import {
  addCalendarDays,
  dateKeyInTimeZone,
  zonedLocalDateTimeToIso,
} from "@/lib/domain/time";
import { getDatabaseEnvironment } from "@/lib/env";
import { quotePostgresIdentifier } from "@/lib/utils";

type ItineraryContextRow = {
  inspector_id: string;
  inspector_name: string;
  inspector_email: string;
  storm_event_id: string;
  storm_event_name: string;
  market_name: string;
  timezone: string;
};

type UpcomingServiceDateRow = {
  service_date: string;
};

type ItineraryAssignmentRow = {
  assignment_id: string;
  start_at: Date;
  end_at: Date;
  status: "approved" | "overridden";
  confirmation_number: string;
  customer_name: string;
  customer_phone: string;
  customer_email: string;
  preferred_communication: "phone" | "text" | "email";
  street_address: string;
  city: string;
  state: string;
  zip_code: string;
  neighborhood: string;
  latitude: number;
  longitude: number;
  property_type: PropertyType;
  priority_score: number;
  urgency: Urgency;
  active_leak: boolean | null;
  summary: string;
  inspector_brief: string | null;
  insurance_carrier: string;
  claim_status: ClaimStatus;
  claim_number: string;
  adjuster_appointment_at: Date | null;
};

export type InspectorItineraryAssignment = {
  assignmentId: string;
  startAt: string;
  endAt: string;
  status: "approved" | "overridden";
  confirmationNumber: string;
  customerName: string;
  customerPhone: string;
  customerEmail: string;
  preferredCommunication: "phone" | "text" | "email";
  streetAddress: string;
  city: string;
  state: string;
  zipCode: string;
  neighborhood: string;
  latitude: number;
  longitude: number;
  propertyType: PropertyType;
  priorityScore: number;
  urgency: Urgency;
  activeLeak: boolean | null;
  summary: string;
  inspectorBrief: string;
  insuranceCarrier: string;
  claimStatus: ClaimStatus;
  claimNumber: string;
  adjusterAppointmentAt: string | null;
};

export type InspectorItinerary = {
  inspector: {
    id: string;
    fullName: string;
    email: string;
  };
  stormEvent: {
    id: string;
    name: string;
    marketName: string;
    timezone: string;
  };
  serviceDate: string;
  assignments: InspectorItineraryAssignment[];
};

export class InspectorItineraryNotFoundError extends Error {
  constructor() {
    super("The selected contractor is not active for the current storm event.");
    this.name = "InspectorItineraryNotFoundError";
  }
}

export class EmptyInspectorItineraryError extends Error {
  constructor(serviceDate: string, upcomingOnly = false) {
    super(
      upcomingOnly
        ? `This contractor has no upcoming approved assignments on or after ${serviceDate}.`
        : `This contractor has no approved assignments on ${serviceDate}.`,
    );
    this.name = "EmptyInspectorItineraryError";
  }
}

export async function getInspectorItinerary(input: {
  inspectorId: string;
  serviceDate?: string;
  now?: Date;
}): Promise<InspectorItinerary> {
  const schema = quotePostgresIdentifier(
    getDatabaseEnvironment().DB_SCHEMA,
  );
  const contextRows = await queryDatabase<ItineraryContextRow>(
    `
      SELECT
        inspector.id AS inspector_id,
        inspector.full_name AS inspector_name,
        inspector.email AS inspector_email,
        event.id AS storm_event_id,
        event.name AS storm_event_name,
        event.market_name,
        event.timezone
      FROM ${schema}.inspectors AS inspector
      CROSS JOIN LATERAL (
        SELECT id, name, market_name, timezone
        FROM ${schema}.storm_events
        WHERE status = 'active'
        ORDER BY created_at DESC
        LIMIT 1
      ) AS event
      WHERE inspector.id = $1
        AND inspector.active = true
      LIMIT 1
    `,
    [input.inspectorId],
  );
  const context = contextRows[0];

  if (!context) {
    throw new InspectorItineraryNotFoundError();
  }

  const recipientEmail = z
    .email("The contractor does not have a valid delivery email.")
    .parse(context.inspector_email);
  const now = input.now ?? new Date();
  const currentServiceDate = dateKeyInTimeZone(now, context.timezone);
  let serviceDate: string;

  if (input.serviceDate) {
    serviceDate = z.iso.date().parse(input.serviceDate);
  } else {
    const upcomingServiceDates =
      await queryDatabase<UpcomingServiceDateRow>(
        `
          SELECT
            to_char(
              assignment.start_at AT TIME ZONE $3,
              'YYYY-MM-DD'
            ) AS service_date
          FROM ${schema}.assignments AS assignment
          INNER JOIN ${schema}.storm_requests AS request
            ON request.id = assignment.request_id
          WHERE assignment.inspector_id = $1
            AND request.storm_event_id = $2
            AND assignment.status IN ('approved', 'overridden')
            AND assignment.end_at > $4
          ORDER BY assignment.start_at
          LIMIT 1
        `,
        [
          context.inspector_id,
          context.storm_event_id,
          context.timezone,
          now,
        ],
      );
    const upcomingServiceDate = upcomingServiceDates[0]?.service_date;

    if (!upcomingServiceDate) {
      throw new EmptyInspectorItineraryError(currentServiceDate, true);
    }

    serviceDate = z.iso.date().parse(upcomingServiceDate);
  }

  const nextServiceDate = addCalendarDays(serviceDate, 1);
  const dayStart = zonedLocalDateTimeToIso(
    serviceDate,
    "00:00",
    context.timezone,
  );
  const dayEnd = zonedLocalDateTimeToIso(
    nextServiceDate,
    "00:00",
    context.timezone,
  );
  const assignmentRows =
    await queryDatabase<ItineraryAssignmentRow>(
      `
        SELECT
          assignment.id AS assignment_id,
          assignment.start_at,
          assignment.end_at,
          assignment.status,
          request.confirmation_number,
          request.full_name AS customer_name,
          request.phone AS customer_phone,
          request.email AS customer_email,
          request.preferred_communication,
          request.street_address,
          request.city,
          request.state,
          request.zip_code,
          request.neighborhood,
          request.latitude,
          request.longitude,
          request.property_type,
          request.priority_score,
          analysis.urgency,
          analysis.active_leak,
          analysis.summary,
          analysis.validated_payload ->> 'inspectorBrief'
            AS inspector_brief,
          request.insurance_carrier,
          request.claim_status,
          request.claim_number,
          request.adjuster_appointment_at
        FROM ${schema}.assignments AS assignment
        INNER JOIN ${schema}.storm_requests AS request
          ON request.id = assignment.request_id
        INNER JOIN ${schema}.request_analyses AS analysis
          ON analysis.request_id = request.id
         AND analysis.is_current = true
        WHERE assignment.inspector_id = $1
          AND request.storm_event_id = $2
          AND assignment.status IN ('approved', 'overridden')
          AND assignment.start_at >= $3
          AND assignment.start_at < $4
        ORDER BY
          assignment.start_at,
          request.priority_score DESC,
          request.confirmation_number
      `,
      [
        context.inspector_id,
        context.storm_event_id,
        dayStart,
        dayEnd,
      ],
    );

  if (assignmentRows.length === 0) {
    throw new EmptyInspectorItineraryError(serviceDate);
  }

  return {
    inspector: {
      id: context.inspector_id,
      fullName: context.inspector_name,
      email: recipientEmail,
    },
    stormEvent: {
      id: context.storm_event_id,
      name: context.storm_event_name,
      marketName: context.market_name,
      timezone: context.timezone,
    },
    serviceDate,
    assignments: assignmentRows.map((assignment) => ({
      assignmentId: assignment.assignment_id,
      startAt: assignment.start_at.toISOString(),
      endAt: assignment.end_at.toISOString(),
      status: assignment.status,
      confirmationNumber: assignment.confirmation_number,
      customerName: assignment.customer_name,
      customerPhone: assignment.customer_phone,
      customerEmail: assignment.customer_email,
      preferredCommunication: assignment.preferred_communication,
      streetAddress: assignment.street_address,
      city: assignment.city,
      state: assignment.state,
      zipCode: assignment.zip_code,
      neighborhood: assignment.neighborhood,
      latitude: assignment.latitude,
      longitude: assignment.longitude,
      propertyType: assignment.property_type,
      priorityScore: assignment.priority_score,
      urgency: assignment.urgency,
      activeLeak: assignment.active_leak,
      summary: assignment.summary,
      inspectorBrief: assignment.inspector_brief ?? assignment.summary,
      insuranceCarrier: assignment.insurance_carrier,
      claimStatus: assignment.claim_status,
      claimNumber: assignment.claim_number,
      adjusterAppointmentAt:
        assignment.adjuster_appointment_at?.toISOString() ?? null,
    })),
  };
}
