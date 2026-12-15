"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  AlertCircle,
  AtSign,
  CheckCircle2,
  Loader2,
  Sparkles,
} from "lucide-react";
import { saveProfileAction } from "@/app/actions/profile";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  normalizeUsername,
  profileFormSchema,
  SUPPORTED_TIMEZONES,
  type ProfileFormInput,
  type ProfileFormValues,
} from "@/lib/validators/profile";

interface ProfileFormProps {
  mode: "create" | "edit";
  initialValues: {
    username: string;
    displayName: string;
    timezone: string;
  };
}

type UsernameCheckState =
  | { status: "idle"; forValue: string }
  | { status: "checking"; forValue: string }
  | { status: "available"; forValue: string; normalized: string }
  | { status: "unavailable"; forValue: string; reason: string };

export function ProfileForm({ mode, initialValues }: ProfileFormProps) {
  const router = useRouter();
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitSuccess, setSubmitSuccess] = useState<string | null>(null);
  const [usernameCheck, setUsernameCheck] = useState<UsernameCheckState>({
    status: "idle",
    forValue: "",
  });

  const {
    register,
    handleSubmit,
    control,
    formState: { errors, isSubmitting },
  } = useForm<ProfileFormInput, unknown, ProfileFormValues>({
    resolver: zodResolver(profileFormSchema),
    defaultValues: {
      username: initialValues.username,
      displayName: initialValues.displayName,
      defaultCurrency: "INR",
      timezone: initialValues.timezone || "Asia/Kolkata",
    },
  });

  const watchedUsername = useWatch({ control, name: "username" }) ?? "";
  const normalizedWatched = normalizeUsername(watchedUsername);
  const initialNormalized = normalizeUsername(initialValues.username);
  const shouldCheckUsername =
    normalizedWatched.length >= 3 &&
    !(mode === "edit" && normalizedWatched === initialNormalized);

  useEffect(() => {
    if (!shouldCheckUsername) {
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setUsernameCheck({ status: "checking", forValue: normalizedWatched });
      try {
        const res = await fetch(
          `/api/profile/username-check?username=${encodeURIComponent(normalizedWatched)}`,
          { signal: controller.signal },
        );
        const data = (await res.json()) as {
          available: boolean;
          normalized: string;
          reason?: string;
        };

        if (data.available) {
          setUsernameCheck({
            status: "available",
            forValue: normalizedWatched,
            normalized: data.normalized,
          });
        } else {
          setUsernameCheck({
            status: "unavailable",
            forValue: normalizedWatched,
            reason: data.reason ?? "Username is unavailable.",
          });
        }
      } catch (err) {
        if ((err as Error).name !== "AbortError") {
          setUsernameCheck({ status: "idle", forValue: normalizedWatched });
        }
      }
    }, 350);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [normalizedWatched, shouldCheckUsername]);

  const activeUsernameCheck: UsernameCheckState =
    shouldCheckUsername && usernameCheck.forValue === normalizedWatched
      ? usernameCheck
      : { status: "idle", forValue: normalizedWatched };

  async function onSubmit(values: ProfileFormValues) {
    setSubmitError(null);
    setSubmitSuccess(null);

    const result = await saveProfileAction(mode, values);
    if (!result.ok) {
      setSubmitError(result.error ?? "Could not save profile.");
      return;
    }

    if (mode === "create") {
      router.push("/dashboard");
      router.refresh();
    } else {
      setSubmitSuccess("Profile updated.");
      router.refresh();
    }
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-5" noValidate>
      {submitError && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-sm text-rose-800 dark:border-rose-900 dark:bg-rose-950/60 dark:text-rose-200"
        >
          <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <span>{submitError}</span>
        </div>
      )}

      {submitSuccess && (
        <div
          role="status"
          className="flex items-start gap-2.5 rounded-2xl border border-emerald-500/35 bg-emerald-500/12 p-3.5 text-sm text-emerald-300"
        >
          <CheckCircle2 className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <span>{submitSuccess}</span>
        </div>
      )}

      <div className="space-y-2">
        <Label htmlFor="username">Unique Username</Label>
        <div className="relative">
          <AtSign
            className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <Input
            id="username"
            placeholder="varshil_99"
            autoComplete="username"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            className="pl-9 font-mono lowercase"
            aria-invalid={Boolean(errors.username)}
            {...register("username", {
              onChange: (event) => {
                event.target.value = event.target.value
                  .toLowerCase()
                  .replace(/^@+/, "")
                  .replace(/\s+/g, "");
              },
            })}
          />
        </div>
        <p className="text-xs text-muted-foreground">
          Friends use your @username to invite you to Parties. Lowercase
          letters, numbers, and underscores (3–24 chars).
          {normalizedWatched &&
            watchedUsername.trim().replace(/^@+/, "") !== normalizedWatched && (
              <span className="ml-1 font-mono text-foreground">
                Will save as @{normalizedWatched}.
              </span>
            )}
        </p>

        {errors.username ? (
          <p className="text-xs font-medium text-rose-600 dark:text-rose-400">
            {errors.username.message}
          </p>
        ) : activeUsernameCheck.status === "checking" ? (
          <p className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
            <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
            Checking availability...
          </p>
        ) : activeUsernameCheck.status === "available" ? (
          <p className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-400">
            <CheckCircle2 className="size-3.5" aria-hidden="true" />
            @{activeUsernameCheck.normalized} is available
          </p>
        ) : activeUsernameCheck.status === "unavailable" ? (
          <p className="inline-flex items-center gap-1.5 text-xs font-medium text-rose-600 dark:text-rose-400">
            <AlertCircle className="size-3.5" aria-hidden="true" />
            {activeUsernameCheck.reason}
          </p>
        ) : null}
      </div>

      <div className="space-y-2">
        <Label htmlFor="displayName">Display Name</Label>
        <Input
          id="displayName"
          placeholder="Varshil Patel"
          autoComplete="name"
          aria-invalid={Boolean(errors.displayName)}
          {...register("displayName")}
        />
        {errors.displayName && (
          <p className="text-xs font-medium text-rose-600 dark:text-rose-400">
            {errors.displayName.message}
          </p>
        )}
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="defaultCurrency">Default Currency</Label>
          <Input
            id="defaultCurrency"
            value="INR (₹) — Indian Rupee"
            readOnly
            disabled
            className="bg-muted/60 text-muted-foreground"
          />
          <input type="hidden" {...register("defaultCurrency")} />
          <p className="text-[11px] text-muted-foreground">
            INR is the MVP currency for exact paise accounting.
          </p>
        </div>

        <div className="space-y-2">
          <Label htmlFor="timezone">Timezone</Label>
          <select
            id="timezone"
            className="flex h-10 w-full rounded-xl border border-[#2A3C2A] bg-[#0C130C] px-3.5 py-2 text-sm text-[#F3F5F0] focus-visible:outline-none focus-visible:border-[#357D39] focus-visible:ring-2 focus-visible:ring-[#357D39]/30"
            {...register("timezone")}
          >
            {SUPPORTED_TIMEZONES.map((tz) => (
              <option key={tz} value={tz}>
                {tz}
              </option>
            ))}
          </select>
          {errors.timezone && (
            <p className="text-xs font-medium text-rose-600 dark:text-rose-400">
              {errors.timezone.message}
            </p>
          )}
        </div>
      </div>

      <Button
        type="submit"
        size="lg"
        className="w-full sm:w-auto"
        disabled={
          isSubmitting || activeUsernameCheck.status === "unavailable"
        }
      >
        {isSubmitting ? (
          <>
            <Loader2 className="size-4 animate-spin" aria-hidden="true" />
            Saving...
          </>
        ) : mode === "create" ? (
          <>
            <Sparkles className="size-4" aria-hidden="true" />
            Finish setup &amp; open dashboard
          </>
        ) : (
          "Save changes"
        )}
      </Button>
    </form>
  );
}
