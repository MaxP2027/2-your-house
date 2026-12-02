"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";
export default function RecoveryForm({ reset }: { reset: boolean }) {
  const router = useRouter();
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        if (busy) return;
        const form = e.currentTarget,
          values = new FormData(form);
        setBusy(true);
        setMessage("");
        try {
          const client = createSupabaseBrowserClient();
          if (!client)
            throw Error("Account services are unavailable. Try again later.");
          if (reset) {
            const password = String(values.get("password"));
            if (password !== values.get("confirm"))
              throw Error("Passwords must match.");
            const { error } = await client.auth.updateUser({ password });
            if (error)
              throw Error(
                "Unable to update the password. Request a new link or choose another password.",
              );
            form.reset();
            router.replace("/dashboard");
            router.refresh();
          } else {
            const { error } = await client.auth.resetPasswordForEmail(
              String(values.get("email")).trim(),
              { redirectTo: window.location.origin + "/auth/confirm" },
            );
            if (error && (error.status === 429 || (error.status ?? 0) >= 500))
              throw Error("Email service unavailable. Please try again later.");
            setMessage(
              "If this address has an account, a reset link will arrive by email.",
            );
          }
        } catch (err) {
          setMessage(err instanceof Error ? err.message : "Please try again.");
        } finally {
          setBusy(false);
        }
      }}
    >
      {reset ? (
        <>
          <label>
            New password
            <input
              required
              name="password"
              type="password"
              autoComplete="new-password"
              minLength={12}
              maxLength={128}
            />
          </label>
          <label>
            Confirm password
            <input
              required
              name="confirm"
              type="password"
              autoComplete="new-password"
              minLength={12}
              maxLength={128}
            />
          </label>
        </>
      ) : (
        <label>
          Email address
          <input required name="email" type="email" autoComplete="email" />
        </label>
      )}
      <button disabled={busy}>
        {reset ? "Save new password" : "Send reset link"}
      </button>
      <p role="status">{message}</p>
    </form>
  );
}
