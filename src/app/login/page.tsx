import { Suspense } from "react";
import { LoginForm } from "@/components/AuthForm";

export const metadata = {
  title: "Sign in — Derchess",
};

export default function LoginPage() {
  return (
    <Suspense>
      <LoginForm />
    </Suspense>
  );
}
