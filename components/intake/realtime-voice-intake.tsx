"use client";

import {
  AudioLines,
  CircleStop,
  LoaderCircle,
  Mic,
  Radio,
  Volume2,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import {
  RealtimeAgent,
  RealtimeSession,
  tool,
  type RealtimeItem,
} from "@openai/agents/realtime";

import {
  voiceIntakePatchSchema,
  type VoiceIntakePatch,
} from "@/lib/intake/voice-schema";
import { cn } from "@/lib/utils";

type TranscriptEntry = {
  id: string;
  role: "Homeowner" | "Voice assistant";
  text: string;
};

function transcriptFromHistory(history: RealtimeItem[]): TranscriptEntry[] {
  return history.flatMap((item): TranscriptEntry[] => {
    if (item.type !== "message" || item.role === "system") {
      return [];
    }

    const text = item.content
      .map((content) => {
        if (content.type === "input_text") {
          return content.text;
        }
        if (content.type === "input_audio") {
          return content.transcript ?? "";
        }
        if (content.type === "output_text") {
          return content.text;
        }
        if (content.type === "output_audio") {
          return content.transcript ?? "";
        }
        return "";
      })
      .filter(Boolean)
      .join(" ");

    return text
      ? [
          {
            id: item.itemId,
            role:
              item.role === "user" ? "Homeowner" : "Voice assistant",
            text,
          },
        ]
      : [];
  });
}

export function RealtimeVoiceIntake({
  allowedDates,
  onPatch,
}: {
  allowedDates: string[];
  onPatch: (patch: VoiceIntakePatch) => void;
}) {
  const sessionRef = useRef<RealtimeSession | null>(null);
  const onPatchRef = useRef(onPatch);
  const [status, setStatus] = useState<
    "idle" | "connecting" | "connected" | "error"
  >("idle");
  const [error, setError] = useState<string | null>(null);
  const [transcript, setTranscript] = useState<TranscriptEntry[]>([]);
  const [agentSpeaking, setAgentSpeaking] = useState(false);

  useEffect(() => {
    onPatchRef.current = onPatch;
  }, [onPatch]);

  useEffect(
    () => () => {
      sessionRef.current?.close();
      sessionRef.current = null;
    },
    [],
  );

  async function startVoiceIntake() {
    setStatus("connecting");
    setError(null);
    setTranscript([]);

    try {
      const tokenResponse = await fetch("/api/realtime/token", {
        method: "POST",
      });
      const tokenPayload = (await tokenResponse.json()) as {
        clientSecret?: string;
        error?: string;
      };

      if (!tokenResponse.ok || !tokenPayload.clientSecret) {
        throw new Error(
          tokenPayload.error ?? "Voice intake could not start.",
        );
      }

      const updateIntakeFields = tool({
        name: "update_intake_fields",
        description:
          "Update editable homeowner intake form fields from confirmed conversation facts. Every field not being updated must be null.",
        parameters: voiceIntakePatchSchema,
        execute: async (patch) => {
          onPatchRef.current(patch);
          const updatedFields = Object.entries(patch)
            .filter(([, value]) => value !== null)
            .map(([key]) => key);

          return JSON.stringify({
            success: true,
            updatedFields,
            note:
              "The visible form was updated. Continue collecting only missing or uncertain information.",
          });
        },
      });
      const agent = new RealtimeAgent({
        name: "Apple Storm Command intake assistant",
        voice: "marin",
        instructions: `
You are the Apple Storm Command homeowner intake voice assistant for a
synthetic case-study prototype serving Pearland and the Pomona community in
Manvel, Texas.

Begin by saying: Do not climb onto your roof or enter an unsafe area. Only
describe conditions you can safely observe from the ground or inside the
property.

If there is immediate danger, injury, entrapment, fire, gas, collapse, water
touching electrical systems, a severely sagging ceiling, or a water-main
rupture, tell the caller to leave the unsafe area and contact emergency
services or the appropriate utility. Clearly say this prototype does not call
them.

Collect contact details, a complete house number and street for a Pearland
property in ZIP 77581 or 77584 or a Pomona-area Manvel property in ZIP 77578,
property type, storm date, a concise description, water intrusion, displaced
shingles, tree or structural impact, temporary protection, inspection
availability, claim stage, carrier and claim number when available, adjuster
appointment, and communication preference. Read the address back and confirm
it; never invent or approximate an address.
Allowed inspection dates are: ${allowedDates.join(", ")}. Times are local to
the service area.

Use update_intake_fields whenever a fact is confirmed. The tool requires every
property; set properties you are not changing to null. Do not guess. Do not ask
about or discuss photo contents; photos are never processed by OpenAI. Never
diagnose damage, determine insurance coverage, promise approval, authorize
repairs, or ask someone to enter an unsafe area. Keep the interview concise and
say that triage is preliminary and manager review is required.
        `.trim(),
        tools: [updateIntakeFields],
      });
      const session = new RealtimeSession(agent, {
        transport: "webrtc",
        tracingDisabled: false,
        config: {
          outputModalities: ["audio"],
          audio: {
            input: {
              transcription: {
                model: "gpt-4o-mini-transcribe",
                language: "en",
              },
              turnDetection: {
                type: "semantic_vad",
                eagerness: "auto",
                create_response: true,
                interrupt_response: true,
              },
              noiseReduction: { type: "near_field" },
            },
            output: { voice: "marin" },
          },
        },
      });

      session.on("history_updated", (history) => {
        setTranscript(transcriptFromHistory(history));
      });
      session.on("audio_start", () => setAgentSpeaking(true));
      session.on("audio_stopped", () => setAgentSpeaking(false));
      session.on("audio_interrupted", () => setAgentSpeaking(false));
      session.on("error", ({ error: sessionError }) => {
        console.error("OpenAI Realtime voice session error", sessionError);
        setError("The Realtime voice session ended unexpectedly.");
        setStatus("error");
      });

      sessionRef.current = session;
      await session.connect({ apiKey: tokenPayload.clientSecret });
      setStatus("connected");
      session.sendMessage(
        "Begin the intake now with the required safety notice, then ask one concise question at a time.",
      );
    } catch (voiceError) {
      sessionRef.current?.close();
      sessionRef.current = null;
      setStatus("error");
      setError(
        voiceError instanceof Error
          ? voiceError.message
          : "Voice intake could not start.",
      );
    }
  }

  function stopVoiceIntake() {
    sessionRef.current?.close();
    sessionRef.current = null;
    setAgentSpeaking(false);
    setStatus("idle");
  }

  const isConnected = status === "connected";

  return (
    <section className="overflow-hidden rounded-2xl border border-slate-700 bg-[var(--charcoal)] text-white shadow-xl shadow-slate-950/10">
      <div className="flex flex-col gap-5 p-5 sm:flex-row sm:items-center">
        <div className="grid size-12 shrink-0 place-items-center rounded-2xl bg-white/10">
          <AudioLines
            className={cn(
              "size-6 text-[#ff938d]",
              agentSpeaking && "animate-pulse",
            )}
          />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-semibold">OpenAI Realtime voice intake</h2>
            {isConnected ? (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-400/10 px-2 py-1 text-[10px] font-bold uppercase tracking-wide text-emerald-200">
                <Radio className="size-3" />
                Live
              </span>
            ) : null}
          </div>
          <p className="mt-1 text-xs leading-5 text-white/55">
            Speak naturally. Confirmed details populate the editable form
            below. Photos never enter the voice session.
          </p>
        </div>
        {isConnected ? (
          <button
            type="button"
            onClick={stopVoiceIntake}
            className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/8 px-4 text-sm font-semibold hover:bg-white/12"
          >
            <CircleStop className="size-4" />
            End voice intake
          </button>
        ) : (
          <button
            type="button"
            onClick={startVoiceIntake}
            disabled={status === "connecting"}
            className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-xl bg-white px-4 text-sm font-semibold text-[var(--charcoal)] disabled:opacity-60"
          >
            {status === "connecting" ? (
              <LoaderCircle className="size-4 animate-spin" />
            ) : (
              <Mic className="size-4 text-[var(--brand)]" />
            )}
            {status === "connecting" ? "Connecting…" : "Start voice intake"}
          </button>
        )}
      </div>

      {error ? (
        <div className="border-t border-white/10 bg-red-500/10 px-5 py-3 text-xs text-red-100">
          {error} No simulated voice mode is used.
        </div>
      ) : null}

      {transcript.length > 0 ? (
        <div className="max-h-48 space-y-3 overflow-y-auto border-t border-white/10 bg-black/10 px-5 py-4">
          {transcript.slice(-6).map((entry) => (
            <div key={entry.id} className="flex items-start gap-3 text-xs">
              <span className="mt-0.5 w-24 shrink-0 font-semibold text-white/45">
                {entry.role}
              </span>
              <p className="leading-5 text-white/80">{entry.text}</p>
            </div>
          ))}
          {agentSpeaking ? (
            <p className="flex items-center gap-2 text-[10px] font-semibold uppercase tracking-wide text-[#ffaaa5]">
              <Volume2 className="size-3" />
              Assistant speaking
            </p>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
