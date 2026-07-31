import { z } from "zod";

const booleanString = z
  .enum(["true", "false"])
  .default("false")
  .transform((value) => value === "true");

const databaseEnvironmentSchema = z.object({
  DATABASE_URL: z.string().min(1, "DATABASE_URL is required"),
  DB_SCHEMA: z
    .string()
    .regex(
      /^[a-z_][a-z0-9_]*$/,
      "DB_SCHEMA must be a lowercase PostgreSQL identifier",
    )
    .default("apple_storm_command"),
  DATABASE_SSL: booleanString,
});

const openAIEnvironmentSchema = z.object({
  OPENAI_API_KEY: z.string().min(1, "OPENAI_API_KEY is required"),
  OPENAI_MODEL: z.string().min(1, "OPENAI_MODEL is required"),
  OPENAI_REALTIME_MODEL: z
    .string()
    .min(1, "OPENAI_REALTIME_MODEL is required"),
});

const geocodingEnvironmentSchema = z.object({
  NOMINATIM_BASE_URL: z
    .url("NOMINATIM_BASE_URL must be a valid URL")
    .default("https://nominatim.openstreetmap.org")
    .transform((value) => value.replace(/\/+$/, "")),
  NOMINATIM_USER_AGENT: z
    .string()
    .trim()
    .min(10, "NOMINATIM_USER_AGENT must identify this application")
    .default("AppleStormCommand/0.1 (storm intake address verification)"),
});

const gmailEnvironmentSchema = z.object({
  gmail_user: z.email("gmail_user must be a valid email address"),
  gmail_app_password: z
    .string()
    .transform((value) => value.replace(/\s+/g, ""))
    .pipe(
      z
        .string()
        .min(16, "gmail_app_password must be a Gmail app password"),
    ),
});

export type DatabaseEnvironment = z.infer<
  typeof databaseEnvironmentSchema
>;
export type OpenAIEnvironment = z.infer<typeof openAIEnvironmentSchema>;
export type GeocodingEnvironment = z.infer<
  typeof geocodingEnvironmentSchema
>;
export type GmailEnvironment = z.infer<typeof gmailEnvironmentSchema>;

let cachedDatabaseEnvironment: DatabaseEnvironment | undefined;
let cachedOpenAIEnvironment: OpenAIEnvironment | undefined;
let cachedGeocodingEnvironment: GeocodingEnvironment | undefined;
let cachedGmailEnvironment: GmailEnvironment | undefined;

function formatEnvironmentError(
  namespace: string,
  error: z.ZodError,
): Error {
  const details = error.issues
    .map((issue) => `${issue.path.join(".")}: ${issue.message}`)
    .join("; ");

  return new Error(`Invalid ${namespace} environment: ${details}`);
}

export function getDatabaseEnvironment(): DatabaseEnvironment {
  if (cachedDatabaseEnvironment) {
    return cachedDatabaseEnvironment;
  }

  const parsed = databaseEnvironmentSchema.safeParse(process.env);

  if (!parsed.success) {
    throw formatEnvironmentError("database", parsed.error);
  }

  cachedDatabaseEnvironment = parsed.data;
  return cachedDatabaseEnvironment;
}

export function getOpenAIEnvironment(): OpenAIEnvironment {
  if (cachedOpenAIEnvironment) {
    return cachedOpenAIEnvironment;
  }

  const parsed = openAIEnvironmentSchema.safeParse(process.env);

  if (!parsed.success) {
    throw formatEnvironmentError("OpenAI", parsed.error);
  }

  cachedOpenAIEnvironment = parsed.data;
  return cachedOpenAIEnvironment;
}

export function getGeocodingEnvironment(): GeocodingEnvironment {
  if (cachedGeocodingEnvironment) {
    return cachedGeocodingEnvironment;
  }

  const parsed = geocodingEnvironmentSchema.safeParse(process.env);

  if (!parsed.success) {
    throw formatEnvironmentError("geocoding", parsed.error);
  }

  cachedGeocodingEnvironment = parsed.data;
  return cachedGeocodingEnvironment;
}

export function getGmailEnvironment(): GmailEnvironment {
  if (cachedGmailEnvironment) {
    return cachedGmailEnvironment;
  }

  const parsed = gmailEnvironmentSchema.safeParse(process.env);

  if (!parsed.success) {
    throw formatEnvironmentError("Gmail", parsed.error);
  }

  cachedGmailEnvironment = parsed.data;
  return cachedGmailEnvironment;
}

export function resetEnvironmentCacheForTests(): void {
  cachedDatabaseEnvironment = undefined;
  cachedOpenAIEnvironment = undefined;
  cachedGeocodingEnvironment = undefined;
  cachedGmailEnvironment = undefined;
}
