import { randomUUID } from "node:crypto";

import nodemailer from "nodemailer";

import { queryDatabase } from "@/lib/db/pool";
import { getDatabaseEnvironment, getGmailEnvironment } from "@/lib/env";
import { buildItineraryEmail } from "@/lib/itineraries/email-template";
import {
  getInspectorItinerary,
  type InspectorItinerary,
} from "@/lib/itineraries/inspector-itinerary";
import { quotePostgresIdentifier } from "@/lib/utils";

type DeliveryStatus = "sent" | "failed";

type DeliveryAuditRow = {
  id: string;
};

export type InspectorItineraryDelivery = {
  inspectorId: string;
  inspectorName: string;
  recipientEmail: string;
  serviceDate: string;
  assignmentCount: number;
  sentAt: string;
  dispatchReference: string;
  providerMessageId: string;
};

export class InspectorItineraryDeliveryError extends Error {
  constructor() {
    super(
      "Gmail could not deliver the contractor itinerary. Confirm the Gmail account and app password, then try again.",
    );
    this.name = "InspectorItineraryDeliveryError";
  }
}

function smtpFailureSummary(error: unknown): string {
  if (!error || typeof error !== "object") {
    return "SMTP delivery failed";
  }

  const details: string[] = [];
  if (
    "code" in error &&
    (typeof error.code === "string" || typeof error.code === "number")
  ) {
    details.push(`code=${String(error.code)}`);
  }
  if (
    "responseCode" in error &&
    typeof error.responseCode === "number"
  ) {
    details.push(`response=${error.responseCode}`);
  }

  return details.length > 0
    ? `SMTP delivery failed (${details.join(", ")})`
    : "SMTP delivery failed";
}

async function recordDelivery(input: {
  deliveryId: string;
  itinerary: InspectorItinerary;
  status: DeliveryStatus;
  providerMessageId?: string;
  errorMessage?: string;
}): Promise<void> {
  const schema = quotePostgresIdentifier(
    getDatabaseEnvironment().DB_SCHEMA,
  );

  await queryDatabase<DeliveryAuditRow>(
    `
      INSERT INTO ${schema}.itinerary_email_deliveries (
        id,
        inspector_id,
        service_date,
        recipient_email,
        assignment_count,
        delivery_status,
        provider_message_id,
        error_message,
        requested_by
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'Storm Manager')
      RETURNING id
    `,
    [
      input.deliveryId,
      input.itinerary.inspector.id,
      input.itinerary.serviceDate,
      input.itinerary.inspector.email,
      input.itinerary.assignments.length,
      input.status,
      input.providerMessageId ?? null,
      input.errorMessage ?? null,
    ],
  );
}

export async function sendInspectorItinerary(input: {
  inspectorId: string;
  serviceDate?: string;
  now?: Date;
}): Promise<InspectorItineraryDelivery> {
  const itinerary = await getInspectorItinerary(input);
  const gmail = getGmailEnvironment();
  const deliveryId = randomUUID();
  const dispatchReference = deliveryId.slice(0, 8).toUpperCase();
  const email = buildItineraryEmail(itinerary, { dispatchReference });
  const senderDomain = gmail.gmail_user.split("@")[1] ?? "gmail.com";
  const messageId =
    `<apple-storm-itinerary-${deliveryId}@${senderDomain}>`;
  const transporter = nodemailer.createTransport({
    host: "smtp.gmail.com",
    port: 465,
    secure: true,
    auth: {
      user: gmail.gmail_user,
      pass: gmail.gmail_app_password,
    },
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 30_000,
  });

  try {
    const sentAt = new Date();
    const result = await transporter.sendMail({
      from: {
        name: "Apple Storm Command",
        address: gmail.gmail_user,
      },
      to: {
        name: itinerary.inspector.fullName,
        address: itinerary.inspector.email,
      },
      replyTo: gmail.gmail_user,
      messageId,
      subject: email.subject,
      text: email.text,
      html: email.html,
      headers: {
        "X-Apple-Storm-Dispatch": dispatchReference,
        "X-Entity-Ref-ID": deliveryId,
      },
    });
    const providerMessageId =
      result.messageId || "smtp-accepted-without-message-id";

    try {
      await recordDelivery({
        deliveryId,
        itinerary,
        status: "sent",
        providerMessageId,
      });
    } catch (auditError) {
      console.error("Unable to record sent itinerary email", {
        message:
          auditError instanceof Error
            ? auditError.message
            : "Unknown database error",
      });
    }

    return {
      inspectorId: itinerary.inspector.id,
      inspectorName: itinerary.inspector.fullName,
      recipientEmail: itinerary.inspector.email,
      serviceDate: itinerary.serviceDate,
      assignmentCount: itinerary.assignments.length,
      sentAt: sentAt.toISOString(),
      dispatchReference,
      providerMessageId,
    };
  } catch (error) {
    const failureSummary = smtpFailureSummary(error);

    try {
      await recordDelivery({
        deliveryId,
        itinerary,
        status: "failed",
        errorMessage: failureSummary,
      });
    } catch (auditError) {
      console.error("Unable to record failed itinerary email", {
        message:
          auditError instanceof Error
            ? auditError.message
            : "Unknown database error",
      });
    }

    console.error("Gmail itinerary delivery failed", {
      message: failureSummary,
      inspectorId: itinerary.inspector.id,
    });
    throw new InspectorItineraryDeliveryError();
  } finally {
    transporter.close();
  }
}
