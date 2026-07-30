import { cookies } from "next/headers";
import { NextResponse } from "next/server";

import {
  createRealtimeClientSecret,
  createVoiceSafetyIdentifier,
} from "@/lib/openai/realtime";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const VOICE_SESSION_COOKIE = "asc_voice_session";

export async function POST(): Promise<NextResponse> {
  const cookieStore = await cookies();
  const existingSessionId = cookieStore.get(VOICE_SESSION_COOKIE)?.value;
  const { sourceId, hashedId } =
    createVoiceSafetyIdentifier(existingSessionId);

  try {
    const clientSecret = await createRealtimeClientSecret(hashedId);
    const response = NextResponse.json(
      {
        clientSecret: clientSecret.value,
        expiresAt: clientSecret.expiresAt,
      },
      {
        headers: {
          "Cache-Control": "no-store",
        },
      },
    );

    if (!existingSessionId) {
      response.cookies.set(VOICE_SESSION_COOKIE, sourceId, {
        httpOnly: true,
        sameSite: "strict",
        secure: process.env.NODE_ENV === "production",
        path: "/",
        maxAge: 60 * 60,
      });
    }

    return response;
  } catch (error) {
    console.error("Unable to create OpenAI Realtime session", error);

    return NextResponse.json(
      {
        error:
          "Voice intake could not start. Check the OpenAI Realtime configuration and try again.",
      },
      {
        status: 502,
        headers: {
          "Cache-Control": "no-store",
        },
      },
    );
  }
}
