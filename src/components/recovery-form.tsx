"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";

export default function RecoveryForm({ reset }: { reset: boolean }) {
  const router = useRouter();
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <form
      method="post"
      onSubmit={async (e) => {
        e.preventDefault();
        if (busy) return;
        const form = e.currentTarget,
          values = new FormData(form);
        setBusy(true);
        setMessage("");
        try {
          const password = String(values.get("password") || "");
          if (reset && password !== values.get("confirm"))
            throw Error("Passwords must match.");
          const response = await fetch("/api/auth/recover", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(
              reset ? { password } : { email: values.get("email") },
            ),
          });
          const result = await response.json();
          if (!response.ok)
            throw Error(
              result.error || "Recovery is unavailable. Try again later.",
            );
          if (reset) {
            form.reset();
            router.replace("/dashboard");
            router.refresh();
          } else {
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
