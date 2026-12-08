import Link from "next/link";
import AccountShell from "@/components/account-shell";
import RecoveryForm from "@/components/recovery-form";
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ expired?: string }>;
}) {
  const expired = (await searchParams).expired;
  return (
    <AccountShell
      title="Reset your password"
      intro={
        expired
          ? "Your reset link expired or was already used. Request another below."
          : "Enter the email address for your account."
      }
      links={<Link href="/login">Back to login</Link>}
    >
      <RecoveryForm reset={false} />
    </AccountShell>
  );
}
