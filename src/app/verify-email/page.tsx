import { VerifyEmailForm } from "@/components/AuthForm";

export const metadata = { title: "Verify email" };

export default async function VerifyEmailPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>;
}) {
  const sp = await searchParams;
  return <VerifyEmailForm token={sp.token ?? ""} />;
}
