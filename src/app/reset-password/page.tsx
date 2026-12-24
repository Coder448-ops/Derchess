"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { ResetPasswordForm } from "@/components/AuthForm";

function Inner() {
  const params = useSearchParams();
  return <ResetPasswordForm token={params.get("token") ?? ""} />;
}

export default function ResetPasswordPage() {
  return (
    <Suspense>
      <Inner />
    </Suspense>
  );
}
