"use client";

import {
  AlertOctagon,
  ArrowLeft,
  ArrowRight,
  Building2,
  CalendarDays,
  CalendarClock,
  Camera,
  CheckCircle2,
  ClipboardCheck,
  FileText,
  Home,
  ImagePlus,
  Info,
  LoaderCircle,
  MapPin,
  Plus,
  ShieldAlert,
  Trash2,
  UserRound,
} from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

import { StormCommandMark } from "@/components/brand/storm-command-mark";
import { RealtimeVoiceIntake } from "@/components/intake/realtime-voice-intake";
import { SiteFooter } from "@/components/site-footer";
import {
  intakeSubmissionSchema,
  type IntakeAnalysis,
  type IntakeSubmission,
} from "@/lib/domain/schemas";
import {
  PEARLAND_SERVICE_AREA,
  type ServiceAreaCity,
} from "@/lib/domain/service-area";
import {
  addCalendarDays,
  dateKeyInTimeZone,
  zonedLocalDateTimeToIso,
} from "@/lib/domain/time";
import {
  MAX_PHOTO_BYTES,
  MAX_PHOTO_COUNT,
} from "@/lib/intake/photo-policy";
import type { VoiceIntakePatch } from "@/lib/intake/voice-schema";
import { cn } from "@/lib/utils";

type LocalAvailabilityWindow = {
  id: string;
  mode: "next_available" | "custom";
  date: string;
  startTime: string;
  endTime: string;
  label: string;
};

type IntakeFormState = {
  fullName: string;
  phone: string;
  email: string;
  streetAddress: string;
  city: ServiceAreaCity;
  zipCode: string;
  propertyType: "residential" | "multifamily" | "commercial";
  availabilityPreference: "custom" | "next_available";
  description: string;
  activeInteriorWaterIntrusion: "yes" | "no" | "unsure";
  missingOrDisplacedShingles: "yes" | "no" | "unsure";
  treeOrStructuralImpact: "yes" | "no" | "unsure";
  temporaryProtectionInstalled: "yes" | "no" | "unsure";
  availabilityWindows: LocalAvailabilityWindow[];
  insuranceCarrier: string;
  claimStatus:
    | "not_opened"
    | "opened"
    | "adjuster_visit_scheduled"
    | "coverage_decision_pending"
    | "approved";
  claimNumber: string;
  preferredCommunication: "phone" | "text" | "email";
};

type IntakeResult = {
  id: string;
  confirmationNumber: string;
  analysis: IntakeAnalysis;
  stage: "intake_received" | "additional_information_needed";
};

const fieldClass =
  "min-h-11 w-full rounded-xl border border-[var(--line-strong)] bg-white px-3 text-sm text-[var(--ink)] outline-none transition placeholder:text-slate-400 focus:border-[var(--brand)] focus:ring-3 focus:ring-red-100";

function Section({
  icon: Icon,
  eyebrow,
  title,
  description,
  children,
}: {
  icon: typeof UserRound;
  eyebrow: string;
  title: string;
  description: string;
  children: ReactNode;
}) {
  return (
    <section className="surface-card overflow-hidden">
      <header className="border-b border-[var(--line)] bg-[var(--surface-muted)] px-5 py-4 sm:px-6">
        <div className="flex items-start gap-3">
          <div className="mt-0.5 grid size-9 shrink-0 place-items-center rounded-xl bg-white text-[var(--brand)] shadow-sm">
            <Icon className="size-4.5" />
          </div>
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.13em] text-[var(--brand)]">
              {eyebrow}
            </p>
            <h2 className="mt-0.5 font-semibold tracking-[-0.02em]">
              {title}
            </h2>
            <p className="mt-1 text-xs leading-5 text-[var(--ink-muted)]">
              {description}
            </p>
          </div>
        </div>
      </header>
      <div className="p-5 sm:p-6">{children}</div>
    </section>
  );
}

function Field({
  label,
  required,
  hint,
  className,
  children,
}: {
  label: string;
  required?: boolean;
  hint?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  return (
    <label className={cn("block", className)}>
      <span className="mb-1.5 block text-xs font-semibold">
        {label}
        {required ? (
          <span className="ml-1 text-[var(--brand)]" aria-hidden="true">
            *
          </span>
        ) : null}
      </span>
      {children}
      {hint ? (
        <span className="mt-1.5 block text-[11px] leading-4 text-[var(--ink-muted)]">
          {hint}
        </span>
      ) : null}
    </label>
  );
}

function TriStateField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: "yes" | "no" | "unsure";
  onChange: (value: "yes" | "no" | "unsure") => void;
}) {
  return (
    <fieldset>
      <legend className="mb-2 text-xs font-semibold">{label}</legend>
      <div className="grid grid-cols-3 gap-1 rounded-xl border border-[var(--line)] bg-[var(--surface-muted)] p-1">
        {(["yes", "no", "unsure"] as const).map((option) => (
          <button
            key={option}
            type="button"
            aria-pressed={value === option}
            onClick={() => onChange(option)}
            className={cn(
              "min-h-9 rounded-lg px-2 text-xs font-semibold capitalize transition",
              value === option
                ? "bg-white text-[var(--ink)] shadow-sm ring-1 ring-black/5"
                : "text-[var(--ink-muted)] hover:text-[var(--ink)]",
            )}
          >
            {option}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

function formatDateLabel(dateKey: string): string {
  return new Intl.DateTimeFormat("en-US", {
    timeZone: "UTC",
    weekday: "short",
    month: "short",
    day: "numeric",
  }).format(new Date(`${dateKey}T12:00:00Z`));
}

function createInitialForm(initialNow: string): IntakeFormState {
  const nextAvailableWindow = createNextAvailableWindow(initialNow);

  return {
    fullName: "",
    phone: "",
    email: "",
    streetAddress: "",
    city: "Pearland",
    zipCode: "77584",
    propertyType: "residential",
    availabilityPreference: "next_available",
    description: "",
    activeInteriorWaterIntrusion: "unsure",
    missingOrDisplacedShingles: "unsure",
    treeOrStructuralImpact: "unsure",
    temporaryProtectionInstalled: "no",
    availabilityWindows: [nextAvailableWindow],
    insuranceCarrier: "",
    claimStatus: "not_opened",
    claimNumber: "",
    preferredCommunication: "phone",
  };
}

function createNextAvailableWindow(initialNow: string): LocalAvailabilityWindow {
  const now = new Date(initialNow);
  const today = dateKeyInTimeZone(now, PEARLAND_SERVICE_AREA.timezone);
  const localParts = new Intl.DateTimeFormat("en-US", {
    timeZone: PEARLAND_SERVICE_AREA.timezone,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(now);
  const values = Object.fromEntries(
    localParts
      .filter(({ type }) => type !== "literal")
      .map(({ type, value }) => [type, value]),
  );
  const currentMinutes = Number(values.hour) * 60 + Number(values.minute);
  const roundedNextHour = Math.ceil((currentMinutes + 60) / 60) * 60;
  const serviceStart = 9 * 60;
  const serviceEnd = 17 * 60;
  const startMinutes = Math.max(serviceStart, roundedNextHour);
  const hasTimeToday = startMinutes + 120 <= serviceEnd;
  const date = hasTimeToday ? today : addCalendarDays(today, 1);
  const start = hasTimeToday ? startMinutes : serviceStart;
  const formatTime = (minutes: number) =>
    `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;

  return {
    id: "initial-window",
    mode: "next_available",
    date,
    startTime: formatTime(start),
    endTime: formatTime(start + 120),
    label: "Next available service window",
  };
}

function createNextAvailableSearchWindows(initialNow: string) {
  const preview = createNextAvailableWindow(initialNow);
  const today = dateKeyInTimeZone(
    new Date(initialNow),
    PEARLAND_SERVICE_AREA.timezone,
  );

  return [0, 1, 2].flatMap((days) => {
    const date = addCalendarDays(today, days);
    if (date < preview.date) {
      return [];
    }

    return [{
      startAt: zonedLocalDateTimeToIso(
        date,
        date === preview.date ? preview.startTime : "09:00",
        PEARLAND_SERVICE_AREA.timezone,
      ),
      endAt: zonedLocalDateTimeToIso(
        date,
        "17:00",
        PEARLAND_SERVICE_AREA.timezone,
      ),
      label: "Next available service window",
    }];
  });
}

function buildSubmission(
  form: IntakeFormState,
  initialNow: string,
): IntakeSubmission {
  return intakeSubmissionSchema.parse({
    fullName: form.fullName,
    phone: form.phone,
    email: form.email,
    streetAddress: form.streetAddress,
    city: form.city,
    state: PEARLAND_SERVICE_AREA.state,
    zipCode: form.zipCode,
    propertyType: form.propertyType,
    availabilityPreference: form.availabilityPreference,
    description: form.description,
    activeInteriorWaterIntrusion:
      form.activeInteriorWaterIntrusion,
    missingOrDisplacedShingles:
      form.missingOrDisplacedShingles,
    treeOrStructuralImpact: form.treeOrStructuralImpact,
    temporaryProtectionInstalled:
      form.temporaryProtectionInstalled,
    availabilityWindows:
      form.availabilityPreference === "next_available"
        ? createNextAvailableSearchWindows(initialNow)
        : form.availabilityWindows.map((window) => ({
            startAt: zonedLocalDateTimeToIso(
              window.date,
              window.startTime,
              PEARLAND_SERVICE_AREA.timezone,
            ),
            endAt: zonedLocalDateTimeToIso(
              window.date,
              window.endTime,
              PEARLAND_SERVICE_AREA.timezone,
            ),
            label: window.label,
          })),
    insuranceCarrier: form.insuranceCarrier,
    claimStatus: form.claimStatus,
    claimNumber: form.claimNumber,
    preferredCommunication: form.preferredCommunication,
  });
}

function ResultView({ result }: { result: IntakeResult }) {
  const urgencyLabel = result.analysis.urgency
    .replaceAll("_", " ")
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
  const stageLabel =
    result.stage === "additional_information_needed"
      ? "Additional information needed"
      : "Intake received";

  return (
    <div className="flex min-h-screen flex-col">
      <header className="mx-auto flex w-full max-w-6xl items-center justify-between px-5 py-6 sm:px-8">
        <StormCommandMark />
        <span className="hidden rounded-full border border-[var(--line)] bg-white px-3 py-1.5 text-xs text-[var(--ink-muted)] sm:block">
          Pearland–Manvel Storm Response Zone
        </span>
      </header>
      <main className="mx-auto w-full max-w-4xl flex-1 px-5 pb-16 pt-6 sm:px-8 sm:pt-12">
        <section className="surface-card overflow-hidden">
          <div className="border-b border-[var(--line)] bg-white p-6 sm:p-8">
            <div className="grid size-12 place-items-center rounded-2xl bg-emerald-50 text-emerald-700">
              <CheckCircle2 className="size-6" />
            </div>
            <p className="mt-6 text-xs font-bold uppercase tracking-[0.14em] text-[var(--brand)]">
              {result.confirmationNumber}
            </p>
            <h1 className="mt-2 text-3xl font-semibold tracking-[-0.045em] sm:text-4xl">
              Your storm request was received.
            </h1>
            <p className="mt-3 max-w-2xl text-sm leading-6 text-[var(--ink-muted)]">
              {result.analysis.customerConfirmation}
            </p>
          </div>

          <div className="grid gap-6 p-6 sm:grid-cols-2 sm:p-8">
            <div className="sm:col-span-2">
              <div className="flex flex-wrap gap-2">
                <span className="rounded-full bg-[var(--brand-soft)] px-3 py-1.5 text-xs font-bold text-[var(--brand-dark)]">
                  Priority rating: {urgencyLabel}
                </span>
                <span className="rounded-full bg-slate-100 px-3 py-1.5 text-xs font-bold text-slate-700">
                  {stageLabel}
                </span>
              </div>
              <h2 className="mt-5 text-xs font-bold uppercase tracking-[0.1em] text-[var(--ink-muted)]">
                Preliminary AI summary
              </h2>
              <p className="mt-2 text-sm leading-6">
                {result.analysis.summary}
              </p>
            </div>
            <div>
              <h3 className="text-xs font-bold uppercase tracking-[0.1em] text-[var(--ink-muted)]">
                Extracted issues
              </h3>
              <ul className="mt-3 space-y-2">
                {result.analysis.detectedIssues.map((issue) => (
                  <li
                    key={issue}
                    className="flex items-start gap-2 text-sm leading-5"
                  >
                    <CheckCircle2 className="mt-0.5 size-3.5 shrink-0 text-emerald-600" />
                    {issue}
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <h3 className="text-xs font-bold uppercase tracking-[0.1em] text-[var(--ink-muted)]">
                Missing-information questions
              </h3>
              {result.analysis.followUpQuestions.length > 0 ? (
                <ul className="mt-3 space-y-2">
                  {result.analysis.followUpQuestions.map((question) => (
                    <li
                      key={question}
                      className="flex items-start gap-2 text-sm leading-5"
                    >
                      <Info className="mt-0.5 size-3.5 shrink-0 text-amber-600" />
                      {question}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-3 text-sm text-[var(--ink-muted)]">
                  No follow-up question was identified.
                </p>
              )}
            </div>
            <div className="rounded-xl border border-[var(--line)] bg-[var(--surface-muted)] p-4 sm:col-span-2">
              <p className="text-[10px] font-bold uppercase tracking-[0.1em] text-[var(--ink-muted)]">
                Recommended next action
              </p>
              <p className="mt-1.5 text-sm font-semibold capitalize">
                {result.analysis.recommendedNextAction.replaceAll("_", " ")}
              </p>
              <p className="mt-2 text-xs leading-5 text-[var(--ink-muted)]">
                Preliminary decision support only. A manager reviews the
                request before any inspector is assigned, and a professional
                inspection is required.
              </p>
            </div>
          </div>
        </section>

        <div className="mt-5 flex flex-col gap-3 sm:flex-row">
          <Link
            href="/"
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-[var(--line-strong)] bg-white px-4 text-sm font-semibold"
          >
            <Home className="size-4" />
            Return home
          </Link>
          <Link
            href="/status"
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-[var(--brand)] px-4 text-sm font-semibold text-white"
          >
            Track my request
            <ArrowRight className="size-4" />
          </Link>
          <Link
            href={`/dashboard?request=${encodeURIComponent(result.id)}`}
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-[var(--line-strong)] bg-white px-4 text-sm font-semibold"
          >
            Open in manager dashboard
            <ArrowRight className="size-4" />
          </Link>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}

export function RequestIntake({ initialNow }: { initialNow: string }) {
  const today = useMemo(
    () =>
      dateKeyInTimeZone(
        new Date(initialNow),
        PEARLAND_SERVICE_AREA.timezone,
      ),
    [initialNow],
  );
  const allowedDates = useMemo(
    () => [0, 1, 2].map((days) => addCalendarDays(today, days)),
    [today],
  );
  const [form, setForm] = useState<IntakeFormState>(() =>
    createInitialForm(initialNow),
  );
  const [photos, setPhotos] = useState<File[]>([]);
  const [photoUrls, setPhotoUrls] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<IntakeResult | null>(null);

  useEffect(
    () => () => photoUrls.forEach((url) => URL.revokeObjectURL(url)),
    [photoUrls],
  );

  const applyVoicePatch = useCallback(
    (patch: VoiceIntakePatch) => {
      setForm((current) => {
        const next = { ...current };
        const scalarFields = [
          "fullName",
          "phone",
          "email",
          "streetAddress",
          "city",
          "zipCode",
          "propertyType",
          "description",
          "activeInteriorWaterIntrusion",
          "missingOrDisplacedShingles",
          "treeOrStructuralImpact",
          "temporaryProtectionInstalled",
          "insuranceCarrier",
          "claimStatus",
          "claimNumber",
          "preferredCommunication",
        ] as const;

        for (const field of scalarFields) {
          const value = patch[field];
          if (value !== null) {
            Object.assign(next, { [field]: value });
          }
        }

        if (patch.zipCode?.startsWith("77578")) {
          next.city = "Manvel";
        } else if (patch.zipCode?.startsWith("77584")) {
          next.city = "Pearland";
        } else if (patch.city === "Manvel") {
          next.zipCode = "77578";
        } else if (
          patch.city === "Pearland" &&
          next.zipCode === "77578"
        ) {
          next.zipCode = "77584";
        }

        if (patch.availabilityWindows !== null) {
          next.availabilityPreference = "custom";
          const validWindows = patch.availabilityWindows
            .filter((window) => allowedDates.includes(window.date))
            .filter((window) => window.endTime > window.startTime)
            .filter(
              (window) =>
                window.startTime >= "09:00" && window.endTime <= "17:00",
            )
            .slice(0, 8)
            .map((window, index) => ({
              ...window,
              mode: "custom" as const,
              id: `voice-${Date.now()}-${index}`,
            }));

          if (validWindows.length > 0) {
            next.availabilityWindows = validWindows;
          }
        }

        if (patch.availabilityPreference === "next_available") {
          next.availabilityPreference = "next_available";
          next.availabilityWindows = [createNextAvailableWindow(initialNow)];
        } else if (patch.availabilityPreference === "custom") {
          next.availabilityPreference = "custom";
        }

        return next;
      });
    },
    [allowedDates, initialNow],
  );

  function updateField<Key extends keyof IntakeFormState>(
    field: Key,
    value: IntakeFormState[Key],
  ) {
    setForm((current) => ({ ...current, [field]: value }));
  }

  function updateAvailability(
    id: string,
    patch: Partial<LocalAvailabilityWindow>,
  ) {
    setForm((current) => ({
      ...current,
      availabilityWindows: current.availabilityWindows.map((window) =>
        window.id === id ? { ...window, ...patch } : window,
      ),
    }));
  }

  function addAvailability() {
    if (form.availabilityWindows.length >= 8) {
      return;
    }
    const nextDate =
      allowedDates[
        Math.min(form.availabilityWindows.length, allowedDates.length - 1)
      ]!;
    updateField("availabilityWindows", [
      ...form.availabilityWindows,
      {
        id: `window-${Date.now()}`,
        mode: "custom",
        date: nextDate,
        startTime: "09:00",
        endTime: "12:00",
        label: "Inspection availability",
      },
    ]);
    updateField("availabilityPreference", "custom");
  }

  function removeAvailability(id: string) {
    if (form.availabilityWindows.length === 1) {
      return;
    }
    updateField(
      "availabilityWindows",
      form.availabilityWindows.filter((window) => window.id !== id),
    );
  }

  function handlePhotos(fileList: FileList | null) {
    setError(null);
    const selected = Array.from(fileList ?? []);

    if (selected.length > MAX_PHOTO_COUNT) {
      setError(`Choose no more than ${MAX_PHOTO_COUNT} photos.`);
      return;
    }
    const invalid = selected.find(
      (file) =>
        !["image/jpeg", "image/png", "image/webp"].includes(file.type) ||
        file.size < 1 ||
        file.size > MAX_PHOTO_BYTES,
    );

    if (invalid) {
      setError(
        `${invalid.name} must be a JPEG, PNG, or WebP image no larger than 5 MB.`,
      );
      return;
    }

    setPhotos(selected);
    setPhotoUrls(selected.map((photo) => URL.createObjectURL(photo)));
  }

  function clearPhotos() {
    setPhotos([]);
    setPhotoUrls([]);
  }

  async function submitIntake(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      for (const window of form.availabilityWindows) {
        if (!allowedDates.includes(window.date)) {
          throw new Error(
            "Inspection availability must be within the next three calendar days.",
          );
        }
        if (window.endTime <= window.startTime) {
          throw new Error(
            "Each availability window must end after it starts.",
          );
        }
        if (window.startTime < "09:00" || window.endTime > "17:00") {
          throw new Error(
            "Inspection availability must be within the 9:00 AM–5:00 PM service window.",
          );
        }
      }

      const submission = buildSubmission(form, initialNow);
      const payload = new FormData();
      payload.set("submission", JSON.stringify(submission));
      photos.forEach((photo) => payload.append("photos", photo));
      const response = await fetch("/api/intake", {
        method: "POST",
        body: payload,
      });
      const responsePayload = (await response.json()) as IntakeResult & {
        error?: string;
      };

      if (!response.ok) {
        throw new Error(
          responsePayload.error ?? "The request could not be submitted.",
        );
      }

      clearPhotos();
      setResult(responsePayload);
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (submissionError) {
      setError(
        submissionError instanceof Error
          ? submissionError.message
          : "The storm request could not be submitted.",
      );
      window.scrollTo({ top: 0, behavior: "smooth" });
    } finally {
      setSubmitting(false);
    }
  }

  if (result) {
    return <ResultView result={result} />;
  }

  return (
    <div className="flex min-h-screen flex-col">
      <header className="border-b border-[var(--line)] bg-white/90 backdrop-blur-xl">
        <div className="mx-auto flex h-17 w-full max-w-6xl items-center justify-between px-5 sm:px-8">
          <StormCommandMark />
          <Link
            href="/"
            className="inline-flex min-h-10 items-center gap-2 rounded-xl px-3 text-xs font-semibold text-[var(--ink-muted)] hover:bg-slate-50 hover:text-[var(--ink)]"
          >
            <ArrowLeft className="size-3.5" />
            Back home
          </Link>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 px-5 pb-16 pt-8 sm:px-8 sm:pt-12">
        <div className="mb-8 max-w-3xl">
          <p className="text-xs font-bold uppercase tracking-[0.14em] text-[var(--brand)]">
            Storm-response intake
          </p>
          <h1 className="mt-2 text-4xl font-semibold tracking-[-0.05em] sm:text-5xl">
            Tell us what happened.
          </h1>
          <p className="mt-4 text-base leading-7 text-[var(--ink-muted)]">
            Submit safely observed storm conditions for preliminary AI triage
            and manager review. This form serves active neighborhood zones in
            Pearland ZIP code 77584 and Manvel ZIP code 77578.
          </p>
        </div>

        <div className="mb-5 flex items-start gap-3 rounded-2xl border border-red-200 bg-red-50 p-4 text-red-950 sm:p-5">
          <ShieldAlert className="mt-0.5 size-5 shrink-0" />
          <div>
            <p className="text-sm font-semibold">Safety comes first</p>
            <p className="mt-1 text-xs leading-5 text-red-800">
              Do not climb onto your roof or enter an unsafe area. Only report
              conditions you can safely observe from the ground or inside the
              property. For immediate danger, leave the area and contact
              emergency services or the appropriate utility; this prototype
              does not contact them.
            </p>
          </div>
        </div>

        <RealtimeVoiceIntake
          allowedDates={allowedDates}
          onPatch={applyVoicePatch}
        />

        {error ? (
          <div
            role="alert"
            className="mt-5 flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-900"
          >
            <AlertOctagon className="mt-0.5 size-4 shrink-0" />
            {error}
          </div>
        ) : null}

        <form onSubmit={submitIntake} className="mt-5 space-y-5">
          <Section
            icon={UserRound}
            eyebrow="Step 1"
            title="Contact and property"
            description="A manager uses these details to review and coordinate the request."
          >
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Full name" required>
                <input
                  required
                  autoComplete="name"
                  value={form.fullName}
                  onChange={(event) =>
                    updateField("fullName", event.target.value)
                  }
                  className={fieldClass}
                />
              </Field>
              <Field label="Phone number" required>
                <input
                  required
                  type="tel"
                  autoComplete="tel"
                  value={form.phone}
                  onChange={(event) =>
                    updateField("phone", event.target.value)
                  }
                  className={fieldClass}
                />
              </Field>
              <Field label="Email" required>
                <input
                  required
                  type="email"
                  autoComplete="email"
                  value={form.email}
                  onChange={(event) =>
                    updateField("email", event.target.value)
                  }
                  className={fieldClass}
                />
              </Field>
              <Field label="Property type" required>
                <select
                  value={form.propertyType}
                  onChange={(event) =>
                    updateField(
                      "propertyType",
                      event.target.value as IntakeFormState["propertyType"],
                    )
                  }
                  className={fieldClass}
                >
                  <option value="residential">Residential</option>
                  <option value="multifamily">Multifamily</option>
                  <option value="commercial">Commercial</option>
                </select>
              </Field>
              <Field
                label="Street address"
                required
                className="sm:col-span-2"
                hint={
                  <>
                    Enter the complete house number and street. The address
                    must verify inside one active neighborhood zone. Address
                    verification ©{" "}
                    <a
                      href="https://www.openstreetmap.org/copyright"
                      target="_blank"
                      rel="noreferrer"
                      className="font-semibold underline underline-offset-2"
                    >
                      OpenStreetMap contributors
                    </a>
                    .
                    <span className="mt-2 block rounded-lg bg-[var(--surface-muted)] p-2.5">
                      Below are several valid addresses in the service area
                      that you can copy and paste for easy testing:
                      <span className="mt-1.5 grid gap-0.5 font-mono text-[10px] text-[var(--ink)]">
                        <span>4410 Willow Crest Ln, Manvel, TX 77578</span>
                        <span>4406 Willow Crest Ln, Manvel, TX 77578</span>
                        <span>4402 Willow Crest Ln, Manvel, TX 77578</span>
                        <span>4322 Willow Crest Ln, Manvel, TX 77578</span>
                        <span>4318 Willow Crest Ln, Manvel, TX 77578</span>
                      </span>
                    </span>
                  </>
                }
              >
                <input
                  required
                  autoComplete="street-address"
                  pattern="\d+[A-Za-z]?(?:-\d+[A-Za-z]?)?(?:\s+1/2)?\s+\S.+"
                  title="Enter a complete street address beginning with a house number"
                  value={form.streetAddress}
                  onChange={(event) =>
                    updateField("streetAddress", event.target.value)
                  }
                  className={fieldClass}
                />
              </Field>
              <Field label="City">
                <div className="relative">
                  <MapPin className="absolute left-3 top-3.5 size-4 text-slate-400" />
                  <select
                    value={form.city}
                    onChange={(event) => {
                      const city = event.target.value as ServiceAreaCity;
                      setForm((current) => ({
                        ...current,
                        city,
                        zipCode:
                          city === "Manvel"
                            ? "77578"
                            : current.zipCode === "77578"
                              ? "77584"
                              : current.zipCode,
                      }));
                    }}
                    className={cn(fieldClass, "pl-9")}
                  >
                    <option value="Pearland">Pearland</option>
                    <option value="Manvel">Manvel</option>
                  </select>
                </div>
              </Field>
              <div className="grid grid-cols-[0.75fr_1.25fr] gap-3">
                <Field label="State">
                  <input
                    value="TX"
                    disabled
                    className={cn(fieldClass, "disabled:bg-slate-50")}
                  />
                </Field>
                <Field label="ZIP code" required>
                  <select
                    value={form.zipCode}
                    onChange={(event) =>
                      updateField("zipCode", event.target.value)
                    }
                    className={fieldClass}
                  >
                    {form.city === "Manvel" ? (
                      <option value="77578">77578</option>
                    ) : (
                      <option value="77584">77584</option>
                    )}
                  </select>
                </Field>
              </div>
            </div>
          </Section>

          <Section
            icon={Building2}
            eyebrow="Step 2"
            title="Safely observed conditions"
            description="Describe only what you can see without climbing or entering an unsafe area."
          >
            <div className="grid gap-5">
              <Field
                label="Description of visible problems"
                required
                hint="Include where water or visible damage appears, whether conditions are changing, and any immediate safety concern."
              >
                <textarea
                  required
                  minLength={10}
                  maxLength={5_000}
                  rows={6}
                  value={form.description}
                  onChange={(event) =>
                    updateField("description", event.target.value)
                  }
                  placeholder="Example: Shingles are missing above the garage and water is dripping through the guest-room ceiling."
                  className={cn(fieldClass, "resize-y py-3 leading-6")}
                />
              </Field>
              <div className="grid gap-4 md:grid-cols-2">
                <TriStateField
                  label="Active interior water intrusion?"
                  value={form.activeInteriorWaterIntrusion}
                  onChange={(value) =>
                    updateField("activeInteriorWaterIntrusion", value)
                  }
                />
                <TriStateField
                  label="Missing or visibly displaced shingles?"
                  value={form.missingOrDisplacedShingles}
                  onChange={(value) =>
                    updateField("missingOrDisplacedShingles", value)
                  }
                />
                <TriStateField
                  label="Tree or structural impact?"
                  value={form.treeOrStructuralImpact}
                  onChange={(value) =>
                    updateField("treeOrStructuralImpact", value)
                  }
                />
                <TriStateField
                  label="Temporary protection or tarping installed?"
                  value={form.temporaryProtectionInstalled}
                  onChange={(value) =>
                    updateField("temporaryProtectionInstalled", value)
                  }
                />
              </div>

              <div>
                <div className="flex items-end justify-between gap-4">
                  <div>
                    <p className="text-xs font-semibold">Optional photos</p>
                    <p className="mt-1 text-[11px] leading-4 text-[var(--ink-muted)]">
                      Up to {MAX_PHOTO_COUNT} JPEG, PNG, or WebP files, 5 MB
                      each. Photos are stored in PostgreSQL and are never sent
                      to OpenAI.
                    </p>
                  </div>
                  {photos.length > 0 ? (
                    <button
                      type="button"
                      onClick={clearPhotos}
                      className="text-xs font-semibold text-[var(--brand)]"
                    >
                      Clear
                    </button>
                  ) : null}
                </div>
                <label className="mt-3 flex min-h-28 cursor-pointer flex-col items-center justify-center rounded-2xl border border-dashed border-[var(--line-strong)] bg-[var(--surface-muted)] px-4 text-center transition hover:border-[var(--brand)] hover:bg-red-50/30">
                  <ImagePlus className="size-5 text-[var(--brand)]" />
                  <span className="mt-2 text-sm font-semibold">
                    Choose safe, ground-level photos
                  </span>
                  <span className="mt-1 text-[11px] text-[var(--ink-muted)]">
                    Never take a photo from a roof or unsafe area
                  </span>
                  <input
                    type="file"
                    multiple
                    accept="image/jpeg,image/png,image/webp"
                    onChange={(event) => handlePhotos(event.target.files)}
                    className="sr-only"
                  />
                </label>
                {photoUrls.length > 0 ? (
                  <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
                    {photoUrls.map((url, index) => (
                      <div
                        key={url}
                        className="overflow-hidden rounded-xl border border-[var(--line)] bg-white"
                      >
                        <Image
                          src={url}
                          alt={`Selected storm photo ${index + 1}`}
                          width={280}
                          height={180}
                          unoptimized
                          className="h-28 w-full object-cover"
                        />
                        <p className="truncate px-2 py-2 text-[10px] text-[var(--ink-muted)]">
                          {photos[index]?.name}
                        </p>
                      </div>
                    ))}
                  </div>
                ) : null}
              </div>
            </div>
          </Section>

          <Section
            icon={CalendarDays}
            eyebrow="Step 3"
            title="Inspection availability"
            description="Choose real local windows within the next three calendar days, including weekends."
          >
            <div className="space-y-3">
              <button
                type="button"
                onClick={() => {
                  updateField(
                    "availabilityWindows",
                    [createNextAvailableWindow(initialNow)],
                  );
                  updateField("availabilityPreference", "next_available");
                }}
                className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-[var(--line-strong)] bg-white px-3 text-xs font-semibold"
              >
                <CalendarClock className="size-3.5" />
                Use next available service window
              </button>
              {form.availabilityWindows.map((window, index) =>
                window.mode === "next_available" ? (
                  <div
                    key={window.id}
                    className="flex flex-col gap-4 rounded-2xl border border-[var(--brand)] bg-red-50 p-4 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div>
                      <p className="text-xs font-bold uppercase tracking-[0.1em] text-[var(--brand)]">
                        Next available service window
                      </p>
                      <p className="mt-1 text-sm font-semibold text-[var(--ink)]">
                        {formatDateLabel(window.date)} · {window.startTime}–{window.endTime}
                      </p>
                      <p className="mt-1 text-xs text-[var(--ink-muted)]">
                        The scheduler will choose the first feasible slot across the next three service days, within our 9:00 AM–5:00 PM service range.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        (() => {
                          updateAvailability(window.id, {
                            mode: "custom",
                            label: "Inspection availability",
                          });
                          updateField("availabilityPreference", "custom");
                        })()
                      }
                      className="inline-flex min-h-10 shrink-0 items-center justify-center rounded-xl border border-[var(--line-strong)] bg-white px-3 text-xs font-semibold"
                    >
                      Choose a different time
                    </button>
                  </div>
                ) : (
                  <div
                    key={window.id}
                    className="grid gap-3 rounded-2xl border border-[var(--line)] bg-[var(--surface-muted)] p-4 md:grid-cols-[1.2fr_0.8fr_0.8fr_1.4fr_auto]"
                  >
                    <Field label={`Date ${index + 1}`}>
                      <select
                        value={window.date}
                        onChange={(event) =>
                          updateAvailability(window.id, {
                            date: event.target.value,
                          })
                        }
                        className={fieldClass}
                      >
                        {allowedDates.map((date) => (
                          <option key={date} value={date}>
                            {formatDateLabel(date)}
                          </option>
                        ))}
                      </select>
                    </Field>
                    <Field label="From">
                      <input
                        type="time"
                        min="09:00"
                        max="17:00"
                        value={window.startTime}
                        onChange={(event) =>
                          updateAvailability(window.id, {
                            startTime: event.target.value,
                          })
                        }
                        className={fieldClass}
                      />
                    </Field>
                    <Field label="Until">
                      <input
                        type="time"
                        min="09:00"
                        max="17:00"
                        value={window.endTime}
                        onChange={(event) =>
                          updateAvailability(window.id, {
                            endTime: event.target.value,
                          })
                        }
                        className={fieldClass}
                      />
                    </Field>
                    <Field label="Label">
                      <input
                        value={window.label}
                        onChange={(event) =>
                          updateAvailability(window.id, {
                            label: event.target.value,
                          })
                        }
                        className={fieldClass}
                      />
                    </Field>
                    <button
                      type="button"
                      aria-label="Remove availability window"
                      disabled={form.availabilityWindows.length === 1}
                      onClick={() => removeAvailability(window.id)}
                      className="mt-5 grid size-11 place-items-center rounded-xl border border-[var(--line)] bg-white text-[var(--ink-muted)] disabled:opacity-30"
                    >
                      <Trash2 className="size-4" />
                    </button>
                  </div>
                ),
              )}
              <button
                type="button"
                onClick={addAvailability}
                disabled={form.availabilityWindows.length >= 8}
                className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-[var(--line-strong)] bg-white px-3 text-xs font-semibold disabled:opacity-50"
              >
                <Plus className="size-3.5" />
                Add availability window
              </button>
            </div>
          </Section>

          <Section
            icon={FileText}
            eyebrow="Step 4"
            title="Insurance coordination"
            description="These details support coordination only; the prototype does not make coverage decisions."
          >
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Insurance claim status" required>
                <select
                  value={form.claimStatus}
                  onChange={(event) =>
                    updateField(
                      "claimStatus",
                      event.target.value as IntakeFormState["claimStatus"],
                    )
                  }
                  className={fieldClass}
                >
                  <option value="not_opened">Not opened</option>
                  <option value="opened">Opened</option>
                  <option value="adjuster_visit_scheduled">
                    Adjuster visit scheduled
                  </option>
                  <option value="coverage_decision_pending">
                    Coverage decision pending
                  </option>
                  <option value="approved">Approved</option>
                </select>
              </Field>
              <Field
                label="Insurance carrier"
                required={form.claimStatus !== "not_opened"}
              >
                <input
                  value={form.insuranceCarrier}
                  onChange={(event) =>
                    updateField("insuranceCarrier", event.target.value)
                  }
                  className={fieldClass}
                />
              </Field>
              <Field label="Claim number" hint="When available">
                <input
                  value={form.claimNumber}
                  onChange={(event) =>
                    updateField("claimNumber", event.target.value)
                  }
                  className={fieldClass}
                />
              </Field>
              <Field
                label="Preferred communication"
                required
                className="sm:col-span-2 sm:max-w-sm"
              >
                <select
                  value={form.preferredCommunication}
                  onChange={(event) =>
                    updateField(
                      "preferredCommunication",
                      event.target
                        .value as IntakeFormState["preferredCommunication"],
                    )
                  }
                  className={fieldClass}
                >
                  <option value="phone">Phone</option>
                  <option value="text">Text</option>
                  <option value="email">Email</option>
                </select>
              </Field>
            </div>
          </Section>

          <section className="surface-card flex flex-col gap-5 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
            <div className="flex items-start gap-3">
              <ClipboardCheck className="mt-0.5 size-5 shrink-0 text-[var(--brand)]" />
              <div>
                <p className="text-sm font-semibold">
                  Ready for preliminary analysis
                </p>
                <p className="mt-1 max-w-xl text-xs leading-5 text-[var(--ink-muted)]">
                  OpenAI receives the text intake fields, never your photos.
                  Output is validated before the request is saved. The call
                  inherits its neighborhood-zone owner automatically, but no
                  appointment is created without manager approval.
                </p>
              </div>
            </div>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex min-h-12 shrink-0 items-center justify-center gap-2 rounded-xl bg-[var(--brand)] px-5 text-sm font-bold text-white shadow-md shadow-red-900/10 transition hover:bg-[var(--brand-dark)] disabled:opacity-60"
            >
              {submitting ? (
                <LoaderCircle className="size-4 animate-spin" />
              ) : (
                <Camera className="size-4" />
              )}
              {submitting ? "Analyzing and saving…" : "Submit storm request"}
            </button>
          </section>
        </form>
      </main>
      <SiteFooter />
    </div>
  );
}
