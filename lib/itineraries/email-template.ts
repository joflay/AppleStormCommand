import { titleFromKey } from "@/lib/dashboard/format";
import { zonedLocalDateTimeToIso } from "@/lib/domain/time";
import type {
  InspectorItinerary,
  InspectorItineraryAssignment,
} from "@/lib/itineraries/inspector-itinerary";

export type ItineraryEmail = {
  subject: string;
  text: string;
  html: string;
};

export type ItineraryEmailOptions = {
  dispatchReference?: string;
};

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function formatServiceDate(
  serviceDate: string,
  timeZone: string,
): string {
  return new Intl.DateTimeFormat("en-US", {
    timeZone,
    dateStyle: "full",
  }).format(
    new Date(zonedLocalDateTimeToIso(serviceDate, "12:00", timeZone)),
  );
}

function formatTime(value: string, timeZone: string): string {
  return new Intl.DateTimeFormat("en-US", {
    timeZone,
    hour: "numeric",
    minute: "2-digit",
    timeZoneName: "short",
  }).format(new Date(value));
}

function formatDateTime(value: string, timeZone: string): string {
  return new Intl.DateTimeFormat("en-US", {
    timeZone,
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZoneName: "short",
  }).format(new Date(value));
}

function priorityLabel(urgency: InspectorItineraryAssignment["urgency"]) {
  return urgency === "high"
    ? "High priority"
    : urgency === "standard"
      ? "Standard priority"
      : "Low priority";
}

function priorityColors(
  urgency: InspectorItineraryAssignment["urgency"],
): { background: string; foreground: string } {
  if (urgency === "high") {
    return { background: "#fee2e2", foreground: "#991b1b" };
  }
  if (urgency === "standard") {
    return { background: "#fef3c7", foreground: "#92400e" };
  }
  return { background: "#e2e8f0", foreground: "#334155" };
}

function openStreetMapUrl(
  assignment: InspectorItineraryAssignment,
): string {
  return (
    "https://www.openstreetmap.org/" +
    `?mlat=${assignment.latitude}&mlon=${assignment.longitude}` +
    `#map=18/${assignment.latitude}/${assignment.longitude}`
  );
}

function claimSummary(
  assignment: InspectorItineraryAssignment,
): string {
  if (assignment.claimStatus === "not_opened") {
    return "No insurance claim opened";
  }

  return [
    titleFromKey(assignment.claimStatus),
    assignment.insuranceCarrier,
    assignment.claimNumber
      ? `Claim ${assignment.claimNumber}`
      : "",
  ]
    .filter(Boolean)
    .join(" · ");
}

function textAssignment(
  assignment: InspectorItineraryAssignment,
  index: number,
  timeZone: string,
): string {
  const lines = [
    `${index + 1}. ${formatTime(assignment.startAt, timeZone)}–${formatTime(
      assignment.endAt,
      timeZone,
    )} · ${priorityLabel(assignment.urgency)} · ${assignment.confirmationNumber}`,
    `${assignment.customerName}`,
    `${assignment.streetAddress}, ${assignment.city}, ${assignment.state} ${assignment.zipCode}`,
    `OpenStreetMap: ${openStreetMapUrl(assignment)}`,
    `Contact: ${assignment.customerPhone} · ${assignment.customerEmail} · prefers ${assignment.preferredCommunication}`,
    `Property: ${titleFromKey(assignment.propertyType)} · ${assignment.neighborhood}`,
    `Active leak: ${
      assignment.activeLeak === null
        ? "Unknown"
        : assignment.activeLeak
          ? "Reported"
          : "Not reported"
    }`,
    `Claim: ${claimSummary(assignment)}`,
    ...(assignment.adjusterAppointmentAt
      ? [
          `Adjuster appointment: ${formatDateTime(
            assignment.adjusterAppointmentAt,
            timeZone,
          )}`,
        ]
      : []),
    `Summary: ${assignment.summary}`,
    `Contractor briefing: ${assignment.inspectorBrief}`,
  ];

  return lines.join("\n");
}

function htmlAssignment(
  assignment: InspectorItineraryAssignment,
  index: number,
  timeZone: string,
): string {
  const colors = priorityColors(assignment.urgency);
  const activeLeak =
    assignment.activeLeak === null
      ? "Unknown"
      : assignment.activeLeak
        ? "Reported"
        : "Not reported";
  const adjuster = assignment.adjusterAppointmentAt
    ? `<div style="margin-top:6px"><strong>Adjuster:</strong> ${escapeHtml(
        formatDateTime(assignment.adjusterAppointmentAt, timeZone),
      )}</div>`
    : "";

  return `
    <section style="margin:0 0 16px;border:1px solid #e2e8f0;border-radius:14px;background:#ffffff;overflow:hidden">
      <div style="padding:14px 16px;background:#f8fafc;border-bottom:1px solid #e2e8f0">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
          <tr>
            <td style="font-size:16px;font-weight:700;color:#17211c">
              ${index + 1}. ${escapeHtml(
                formatTime(assignment.startAt, timeZone),
              )}–${escapeHtml(formatTime(assignment.endAt, timeZone))}
            </td>
            <td align="right">
              <span style="display:inline-block;padding:4px 8px;border-radius:999px;background:${colors.background};color:${colors.foreground};font-size:11px;font-weight:700">
                ${escapeHtml(priorityLabel(assignment.urgency))}
              </span>
            </td>
          </tr>
        </table>
      </div>
      <div style="padding:16px;color:#334155;font-size:14px;line-height:1.55">
        <div style="font-size:17px;font-weight:700;color:#17211c">${escapeHtml(
          assignment.customerName,
        )}</div>
        <div style="margin-top:2px;color:#64748b">${escapeHtml(
          assignment.confirmationNumber,
        )} · ${escapeHtml(titleFromKey(assignment.propertyType))} · ${escapeHtml(
          assignment.neighborhood,
        )}</div>
        <div style="margin-top:12px">
          <strong>Address:</strong> ${escapeHtml(
            `${assignment.streetAddress}, ${assignment.city}, ${assignment.state} ${assignment.zipCode}`,
          )}
          · <a href="${openStreetMapUrl(
            assignment,
          )}" style="color:#b6322c;font-weight:700">Open map</a>
        </div>
        <div style="margin-top:6px"><strong>Contact:</strong> ${escapeHtml(
          assignment.customerPhone,
        )} · ${escapeHtml(assignment.customerEmail)} · prefers ${escapeHtml(
          assignment.preferredCommunication,
        )}</div>
        <div style="margin-top:6px"><strong>Active leak:</strong> ${escapeHtml(
          activeLeak,
        )}</div>
        <div style="margin-top:6px"><strong>Claim:</strong> ${escapeHtml(
          claimSummary(assignment),
        )}</div>
        ${adjuster}
        <div style="margin-top:12px;padding:12px;border-radius:10px;background:#f8fafc">
          <div style="font-weight:700;color:#17211c">Request summary</div>
          <div style="margin-top:4px">${escapeHtml(assignment.summary)}</div>
        </div>
        <div style="margin-top:10px;padding:12px;border-left:3px solid #b6322c;background:#fff7f6">
          <div style="font-weight:700;color:#17211c">Contractor briefing</div>
          <div style="margin-top:4px">${escapeHtml(
            assignment.inspectorBrief,
          )}</div>
        </div>
      </div>
    </section>
  `;
}

export function buildItineraryEmail(
  itinerary: InspectorItinerary,
  options: ItineraryEmailOptions = {},
): ItineraryEmail {
  const serviceDateLabel = formatServiceDate(
    itinerary.serviceDate,
    itinerary.stormEvent.timezone,
  );
  const assignmentLabel =
    itinerary.assignments.length === 1
      ? "1 approved stop"
      : `${itinerary.assignments.length} approved stops`;
  const dispatchLabel = options.dispatchReference
    ? ` · Dispatch ${options.dispatchReference}`
    : "";
  const subject =
    `Apple Storm Command — ${serviceDateLabel} itinerary` + dispatchLabel;
  const text = [
    `Hello ${itinerary.inspector.fullName},`,
    "",
    `Here is your manager-issued itinerary for ${serviceDateLabel}.`,
    `${itinerary.stormEvent.name} · ${itinerary.stormEvent.marketName}`,
    `${assignmentLabel}. Work is listed in scheduled order.`,
    ...(options.dispatchReference
      ? [`Dispatch reference: ${options.dispatchReference}`]
      : []),
    "",
    ...itinerary.assignments.flatMap((assignment, index) => [
      textAssignment(
        assignment,
        index,
        itinerary.stormEvent.timezone,
      ),
      "",
    ]),
    "Assess conditions on arrival and proceed within your professional safety judgment. Contact the storm manager before changing an approved appointment.",
    "",
    "Apple Storm Command",
  ].join("\n");
  const assignmentsHtml = itinerary.assignments
    .map((assignment, index) =>
      htmlAssignment(
        assignment,
        index,
        itinerary.stormEvent.timezone,
      ),
    )
    .join("");
  const html = `
    <!doctype html>
    <html lang="en">
      <body style="margin:0;background:#eef2ef;font-family:Arial,Helvetica,sans-serif">
        <div style="display:none;max-height:0;overflow:hidden">
          ${escapeHtml(assignmentLabel)} for ${escapeHtml(serviceDateLabel)}
        </div>
        <div style="max-width:720px;margin:0 auto;padding:24px 12px">
          <header style="padding:22px;border-radius:16px 16px 0 0;background:#17211c;color:#ffffff">
            <div style="font-size:12px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:#f5b0aa">
              Apple Storm Command
            </div>
            <h1 style="margin:8px 0 0;font-size:24px;line-height:1.25">
              ${escapeHtml(serviceDateLabel)} itinerary
            </h1>
            <p style="margin:8px 0 0;color:#d7dfda;font-size:14px">
              ${escapeHtml(itinerary.stormEvent.name)} · ${escapeHtml(
                itinerary.stormEvent.marketName,
              )}
            </p>
          </header>
          <main style="padding:20px;background:#f8fafc;border:1px solid #dfe5e1;border-top:0">
            <p style="margin:0 0 6px;color:#17211c;font-size:16px">
              Hello <strong>${escapeHtml(
                itinerary.inspector.fullName,
              )}</strong>,
            </p>
            <p style="margin:0 0 18px;color:#64748b;font-size:14px;line-height:1.5">
              The storm manager issued ${escapeHtml(
                assignmentLabel,
              )}. Stops are listed in scheduled order.
            </p>
            ${assignmentsHtml}
            <div style="padding:12px 14px;border-radius:10px;background:#fff7ed;color:#7c2d12;font-size:13px;line-height:1.5">
              Assess conditions on arrival and proceed within your professional safety judgment. Contact the storm manager before changing an approved appointment.
            </div>
          </main>
          <footer style="padding:14px 20px;border-radius:0 0 16px 16px;background:#ffffff;border:1px solid #dfe5e1;border-top:0;color:#64748b;font-size:11px;line-height:1.5">
            This operational itinerary was sent manually from Apple Storm Command. It contains synthetic demonstration customer data.
            ${
              options.dispatchReference
                ? `<br>Dispatch reference: ${escapeHtml(options.dispatchReference)}`
                : ""
            }
          </footer>
        </div>
      </body>
    </html>
  `;

  return { subject, text, html };
}
