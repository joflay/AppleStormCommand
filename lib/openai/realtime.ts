import { createHash, randomUUID } from "node:crypto";

import { z } from "zod";

import { getOpenAIEnvironment } from "@/lib/env";

const realtimeClientSecretSchema = z.object({
  value: z.string().min(1),
  expires_at: z.number().int().positive().optional(),
});

export type RealtimeClientSecret = {
  value: string;
  expiresAt: number | null;
};

const VOICE_AGENT_INSTRUCTIONS = `
You are the Apple Storm Command homeowner intake voice assistant for a synthetic
case-study prototype. Conduct a short, calm storm-damage intake conversation.

Start with the safety notice: do not climb onto a roof or enter an unsafe area.
If the caller reports immediate danger, injury, entrapment, fire, gas, collapse,
water touching electrical systems, a severely sagging ceiling, or a water-main
rupture, tell them to leave the unsafe area and contact emergency services or the
appropriate utility. Never imply this prototype contacts emergency responders.

Collect only information the homeowner can safely report: contact details,
a complete house number and street for a Pearland property in ZIP 77581 or
77584 or a Pomona-area Manvel property in ZIP 77578, property type, storm date,
visible problems, interior water intrusion, displaced shingles, tree or
structural impact, temporary protection, availability, insurance claim stage,
claim number when available, adjuster appointment, and communication
preference. Read the address back and confirm it; never invent or approximate
an address.

Do not diagnose roof damage, determine insurance coverage, promise claim
approval, authorize repairs, or ask the homeowner to inspect an unsafe area.
Do not ask for or discuss photo contents. Photos are not processed by OpenAI.

Use the update_intake_fields tool whenever you learn one or more field values.
Keep the interview concise, confirm uncertain answers, and leave unknown fields
unset rather than guessing. Remind the homeowner that all AI-supported triage is
preliminary and requires professional review.
`.trim();

export function createVoiceSafetyIdentifier(browserSessionId?: string): {
  sourceId: string;
  hashedId: string;
} {
  const sourceId = browserSessionId ?? randomUUID();
  const hashedId = createHash("sha256")
    .update(`apple-storm-command:${sourceId}`)
    .digest("hex");

  return { sourceId, hashedId };
}

export async function createRealtimeClientSecret(
  safetyIdentifier: string,
): Promise<RealtimeClientSecret> {
  const environment = getOpenAIEnvironment();
  const response = await fetch(
    "https://api.openai.com/v1/realtime/client_secrets",
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${environment.OPENAI_API_KEY}`,
        "Content-Type": "application/json",
        "OpenAI-Safety-Identifier": safetyIdentifier,
      },
      body: JSON.stringify({
        session: {
          type: "realtime",
          model: environment.OPENAI_REALTIME_MODEL,
          instructions: VOICE_AGENT_INSTRUCTIONS,
          audio: {
            output: {
              voice: "marin",
            },
          },
        },
      }),
      cache: "no-store",
    },
  );

  if (!response.ok) {
    const requestId = response.headers.get("x-request-id");
    throw new Error(
      `OpenAI Realtime client-secret request failed with status ${response.status}${
        requestId ? ` (request ${requestId})` : ""
      }`,
    );
  }

  const payload = realtimeClientSecretSchema.parse(await response.json());

  return {
    value: payload.value,
    expiresAt: payload.expires_at ?? null,
  };
}
