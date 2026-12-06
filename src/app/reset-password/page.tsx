import { Suspense } from "react";
import { ResetPasswordForm } from "@/components/AuthForm";

export const metadata = { title: "Reset password" };

function TokenReader() {
  const params = new URLSearchParams(typeof window !== "undefined" ? window.location.search : "");
  return <ResetPasswordForm token={params.get("token") ?? ""} />;
}

// server-side search params
async function Read({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const sp = await searchParams;
  return <ResetPasswordForm token={sp.token ?? ""} />;
}

export default function ResetPasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>;
}) {
  void TokenReader;
  return (
    <Suspense>
      <Read searchParams={searchParams} />
    </Suspense>
  );
}
