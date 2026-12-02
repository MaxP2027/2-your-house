import Link from "next/link";
import { redirect } from "next/navigation";
import { getAccount } from "@/lib/auth";
import AccountShell from "@/components/account-shell";
import RecoveryForm from "@/components/recovery-form";
export default async function Page() {
  if (!(await getAccount())) redirect("/recover?expired=1");
  return (
    <AccountShell
      title="Choose a new password"
      intro="Use at least 12 characters."
      links={<Link href="/recover">Request another link</Link>}
    >
      <RecoveryForm reset />
    </AccountShell>
  );
}
