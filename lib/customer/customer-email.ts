import nodemailer from "nodemailer";

import { getGmailEnvironment } from "@/lib/env";

type CustomerEmailKind = "booking_confirmation" | "appointment_scheduled";

export type CustomerEmailDelivery = {
  kind: CustomerEmailKind;
  recipientEmail: string;
  sent: boolean;
  messageId?: string;
  error?: string;
};

type CustomerBookingConfirmationInput = {
  fullName: string;
  email: string;
  confirmationNumber: string;
  stage: string;
};

type CustomerAppointmentInput = {
  fullName: string;
  email: string;
  confirmationNumber: string;
  inspectorName: string;
  startAt: Date;
  endAt: Date;
  timeZone: string;
  streetAddress: string;
  city: string;
  state: string;
  zipCode: string;
};

function escapeHtml(value: string): string {
  return value.replace(
    /[&<>"]/g,
    (character) =>
      ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
      })[character] ?? character,
  );
}

function createTransporter() {
  const gmail = getGmailEnvironment();
  return {
    gmail,
    transporter: nodemailer.createTransport({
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
    }),
  };
}

function formatAppointmentTime(input: CustomerAppointmentInput): string {
  return new Intl.DateTimeFormat("en-US", {
    timeZone: input.timeZone,
    dateStyle: "full",
    timeStyle: "short",
  }).format(input.startAt) +
    "–" +
    new Intl.DateTimeFormat("en-US", {
      timeZone: input.timeZone,
      timeStyle: "short",
    }).format(input.endAt);
}

export async function sendCustomerBookingConfirmation(
  input: CustomerBookingConfirmationInput,
): Promise<CustomerEmailDelivery> {
  const kind = "booking_confirmation" as const;
  let transporter: ReturnType<typeof nodemailer.createTransport> | null = null;

  try {
    const setup = createTransporter();
    const { gmail } = setup;
    transporter = setup.transporter;
    const safeName = escapeHtml(input.fullName);
    const safeConfirmation = escapeHtml(input.confirmationNumber);
    const messageId = `<apple-storm-customer-${input.confirmationNumber.toLowerCase()}@${gmail.gmail_user.split("@")[1]}>`;
    const result = await transporter.sendMail({
      from: { name: "Apple Storm Command", address: gmail.gmail_user },
      to: { name: input.fullName, address: input.email },
      replyTo: gmail.gmail_user,
      messageId,
      subject: `Request received — ${input.confirmationNumber}`,
      text: `Hello ${input.fullName},\n\nWe received your storm-damage request. Your confirmation number is ${input.confirmationNumber}. The request is currently ${input.stage.replaceAll("_", " ")} and remains subject to preliminary triage and manager review.\n\nKeep this confirmation number and the email address you used to check status at the customer tracking portal.\n\nApple Storm Command`,
      html: `<p>Hello ${safeName},</p><p>We received your storm-damage request.</p><p><strong>Confirmation number:</strong> ${safeConfirmation}<br><strong>Status:</strong> ${escapeHtml(input.stage.replaceAll("_", " "))}</p><p>Your request remains subject to preliminary triage and manager review. Keep this confirmation number and the email address you used to check status at the customer tracking portal.</p><p>Apple Storm Command</p>`,
    });

    return {
      kind,
      recipientEmail: input.email,
      sent: true,
      messageId: result.messageId ?? messageId,
    };
  } catch (error) {
    return {
      kind,
      recipientEmail: input.email,
      sent: false,
      error: error instanceof Error ? error.message : "SMTP delivery failed",
    };
  } finally {
    transporter?.close();
  }
}

export async function sendCustomerAppointmentScheduled(
  input: CustomerAppointmentInput,
): Promise<CustomerEmailDelivery> {
  const kind = "appointment_scheduled" as const;
  let transporter: ReturnType<typeof nodemailer.createTransport> | null = null;

  try {
    const setup = createTransporter();
    const { gmail } = setup;
    transporter = setup.transporter;
    const appointmentTime = formatAppointmentTime(input);
    const safeName = escapeHtml(input.fullName);
    const safeAddress = escapeHtml(
      `${input.streetAddress}, ${input.city}, ${input.state} ${input.zipCode}`,
    );
    const messageId = `<apple-storm-appointment-${input.confirmationNumber.toLowerCase()}@${gmail.gmail_user.split("@")[1]}>`;
    const result = await transporter.sendMail({
      from: { name: "Apple Storm Command", address: gmail.gmail_user },
      to: { name: input.fullName, address: input.email },
      replyTo: gmail.gmail_user,
      messageId,
      subject: `Inspection scheduled — ${input.confirmationNumber}`,
      text: `Hello ${input.fullName},\n\nYour Apple Storm Command inspection has been scheduled.\n\nAppointment: ${appointmentTime}\nInspector: ${input.inspectorName}\nAddress: ${input.streetAddress}, ${input.city}, ${input.state} ${input.zipCode}\nConfirmation number: ${input.confirmationNumber}\n\nPlease keep this message for your records. The appointment was scheduled after manager review.\n\nApple Storm Command`,
      html: `<p>Hello ${safeName},</p><p>Your Apple Storm Command inspection has been scheduled.</p><p><strong>Appointment:</strong> ${escapeHtml(appointmentTime)}<br><strong>Inspector:</strong> ${escapeHtml(input.inspectorName)}<br><strong>Address:</strong> ${safeAddress}<br><strong>Confirmation number:</strong> ${escapeHtml(input.confirmationNumber)}</p><p>Please keep this message for your records. The appointment was scheduled after manager review.</p><p>Apple Storm Command</p>`,
    });

    return {
      kind,
      recipientEmail: input.email,
      sent: true,
      messageId: result.messageId ?? messageId,
    };
  } catch (error) {
    return {
      kind,
      recipientEmail: input.email,
      sent: false,
      error: error instanceof Error ? error.message : "SMTP delivery failed",
    };
  } finally {
    transporter?.close();
  }
}
