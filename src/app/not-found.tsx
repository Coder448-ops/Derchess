import Link from "next/link";

export default function NotFound() {
  return (
    <div className="min-h-[60vh] flex flex-col items-center justify-center text-center gap-4 px-4">
      <h1 className="font-display text-3xl text-white">Page not found</h1>
      <p className="text-ink-500 text-sm max-w-md">
        This page is not available in the static edition, or the link is out of date.
      </p>
      <Link href="/" className="btn btn-primary">
        Back to home
      </Link>
    </div>
  );
}
