import type { ReactNode } from "react";
import { IconChevronLeft } from "./Icons";

interface DetailHeaderProps {
  title: string;
  backHref?: string;
  right?: ReactNode;
}

export default function DetailHeader({ title, backHref = "#/", right }: DetailHeaderProps) {
  return (
    <header className="topbar">
      <a className="icon-btn" href={backHref} aria-label="Go back">
        <IconChevronLeft size={24} />
      </a>
      <div className="topbar-title">
        <span className="topbar-title-main">{title}</span>
      </div>
      <div className="topbar-right">{right ?? <span className="icon-btn-spacer" />}</div>
    </header>
  );
}
