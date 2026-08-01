import { queryDatabase } from "@/lib/db/pool";
import { intakeAnalysisSchema } from "@/lib/domain/schemas";
import { getDatabaseEnvironment } from "@/lib/env";
import type {
  CustomerAppointment,
  CustomerRequestLookup,
  CustomerRequestStatus,
} from "@/lib/customer/types";
import { quotePostgresIdentifier } from "@/lib/utils";

type CustomerRequestRow = {
  confirmation_number: string;
  full_name: string;
  street_address: string;
  city: string;
  state: string;
  zip_code: string;
  neighborhood: string;
  preferred_communication: "phone" | "text" | "email";
  claim_status: CustomerRequestStatus["claimStatus"];
  stage: CustomerRequestStatus["stage"];
  priority_score: number;
  created_at: Date;
  updated_at: Date;
  validated_payload: unknown;
  assignment_inspector_name: string | null;
  assignment_start_at: Date | null;
  assignment_end_at: Date | null;
  assignment_status: CustomerAppointment["status"] | null;
};

type AvailabilityRow = {
  id: string;
  start_at: Date;
  end_at: Date;
  label: string;
};

function firstName(fullName: string): string {
  return fullName.trim().split(/\s+/)[0] || "there";
}

export async function getCustomerRequestStatus(
  input: CustomerRequestLookup,
): Promise<CustomerRequestStatus | null> {
  const schema = quotePostgresIdentifier(
    getDatabaseEnvironment().DB_SCHEMA,
  );
  const [request] = await queryDatabase<CustomerRequestRow>(
    `
      SELECT
        request.confirmation_number,
        request.full_name,
        request.street_address,
        request.city,
        request.state,
        request.zip_code,
        request.neighborhood,
        request.preferred_communication,
        request.claim_status,
        request.stage,
        request.priority_score,
        request.created_at,
        request.updated_at,
        analysis.validated_payload,
        inspector.full_name AS assignment_inspector_name,
        assignment.start_at AS assignment_start_at,
        assignment.end_at AS assignment_end_at,
        assignment.status AS assignment_status
      FROM ${schema}.storm_requests AS request
      INNER JOIN ${schema}.request_analyses AS analysis
        ON analysis.request_id = request.id
       AND analysis.is_current = true
      LEFT JOIN LATERAL (
        SELECT active_assignment.*
        FROM ${schema}.assignments AS active_assignment
        WHERE active_assignment.request_id = request.id
          AND active_assignment.status IN ('approved', 'overridden', 'completed')
        ORDER BY active_assignment.updated_at DESC
        LIMIT 1
      ) AS assignment ON true
      LEFT JOIN ${schema}.inspectors AS inspector
        ON inspector.id = assignment.inspector_id
      WHERE UPPER(request.confirmation_number) = $1
        AND LOWER(request.email) = $2
      LIMIT 1
    `,
    [input.confirmationNumber, input.email],
  );

  if (!request) {
    return null;
  }

  const availability = await queryDatabase<AvailabilityRow>(
    `
      SELECT id, start_at, end_at, label
      FROM ${schema}.request_availability_windows
      WHERE request_id = (
        SELECT id
        FROM ${schema}.storm_requests
        WHERE confirmation_number = $1
        LIMIT 1
      )
      ORDER BY start_at
    `,
    [request.confirmation_number],
  );
  const analysis = intakeAnalysisSchema.parse(request.validated_payload);
  const appointment =
    request.assignment_inspector_name &&
    request.assignment_start_at &&
    request.assignment_end_at &&
    request.assignment_status
      ? {
          inspectorName: request.assignment_inspector_name,
          startAt: request.assignment_start_at.toISOString(),
          endAt: request.assignment_end_at.toISOString(),
          status: request.assignment_status,
        }
      : null;

  return {
    confirmationNumber: request.confirmation_number,
    homeownerFirstName: firstName(request.full_name),
    streetAddress: request.street_address,
    city: request.city,
    state: request.state,
    zipCode: request.zip_code,
    neighborhood: request.neighborhood,
    preferredCommunication: request.preferred_communication,
    claimStatus: request.claim_status,
    stage: request.stage,
    priorityScore: request.priority_score,
    createdAt: request.created_at.toISOString(),
    updatedAt: request.updated_at.toISOString(),
    analysis: {
      summary: analysis.summary,
      detectedIssues: analysis.detectedIssues,
      activeLeak: analysis.activeLeak,
      urgency: analysis.urgency,
      urgencyReasons: analysis.urgencyReasons,
      recommendedNextAction: analysis.recommendedNextAction,
      missingInformation: analysis.missingInformation,
      followUpQuestions: analysis.followUpQuestions,
      customerConfirmation: analysis.customerConfirmation,
    },
    availabilityWindows: availability.map((window) => ({
      id: window.id,
      startAt: window.start_at.toISOString(),
      endAt: window.end_at.toISOString(),
      label: window.label,
    })),
    appointment,
  };
}
