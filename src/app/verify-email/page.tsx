"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { VerifyEmailForm } from "@/components/AuthForm";

function Inner() {
  const params = useSearchParams();
  return <VerifyEmailForm token={params.get("token") ?? ""} />;
}

export default function VerifyEmailPage() {
  return (
    <Suspense>
      <Inner />
    </Suspense>
  );
}
