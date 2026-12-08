import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getSiteOrigin } from "@/lib/config";
import {
  checkOrigin,
  failure,
  isRateLimited,
  jsonResponse,
  rateLimitFailure,
  readInput,
  unexpectedFailure,
} from "@/lib/http";
import { resendSchema } from "@/lib/validation";

const inputSchema = z.union([
  resendSchema,
  z.object({ password: z.string().min(12).max(128) }).strict(),
]);
export async function POST(request: Request) {
  try {
    const rejected = checkOrigin(request);
    if (rejected) return rejected;
    const input = await readInput(request, inputSchema);
    if (input.response) return input.response;
    const client = await createSupabaseServerClient();
    if ("email" in input.data) {
      const { error } = await client.auth.resetPasswordForEmail(
        input.data.email,
        { redirectTo: getSiteOrigin() + "/auth/confirm" },
      );
      if (error && isRateLimited(error)) return rateLimitFailure();
      if (error && (error.status ?? 0) >= 500)
        return unexpectedFailure(error, "password_recovery");
      return jsonResponse({ ok: true });
    }
    const { error } = await client.auth.updateUser({
      password: input.data.password,
    });
    if (error)
      return failure(
        "Unable to update the password. Request another link or choose a different password.",
        400,
      );
    return jsonResponse({ ok: true });
  } catch (error) {
    return unexpectedFailure(error, "password_recovery");
  }
}
