import type { ReactNode } from "react";

export interface IconProps {
  size?: number;
  className?: string;
}

function Icon({
  children,
  size = 22,
  className,
  strokeWidth = 1.9,
}: IconProps & { children: ReactNode; strokeWidth?: number }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      className={className}
    >
      {children}
    </svg>
  );
}

export function IconHome(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M3 10.8 12 3.2l9 7.6" />
      <path d="M5.5 9.5V20a1 1 0 0 0 1 1h11a1 1 0 0 0 1-1V9.5" />
      <path d="M9.5 21v-6h5v6" />
    </Icon>
  );
}

export function IconPlay(props: IconProps) {
  return (
    <Icon {...props}>
      <circle cx="12" cy="12" r="9" />
      <path d="m10 8.3 5.6 3.7L10 15.7z" fill="currentColor" stroke="none" />
    </Icon>
  );
}

export function IconPuzzle(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M19.4 7.9a1 1 0 0 1 .3.9c.1.5.5.9 1 1a2.5 2.5 0 1 1 0 4.9c-.5.1-.9.5-1 1a1 1 0 0 1-.3.9l-1.6 1.6a1 1 0 0 1-1.4 0 1 1 0 0 0-.9-.3c-.5.1-.9.5-1 1a2.5 2.5 0 1 1-4.9 0c-.1-.5-.5-.9-1-1a1 1 0 0 0-.9.3 1 1 0 0 1-1.4 0l-1.6-1.6a1 1 0 0 1 0-1.4c.2-.3.4-.6.3-.9-.1-.5-.5-.9-1-1a2.5 2.5 0 1 1 0-4.9c.5-.1.9-.5 1-1a1 1 0 0 1 .3-.9l1.6-1.6a1 1 0 0 1 1.4 0c.3.2.6.4.9.3.5-.1.9-.5 1-1a2.5 2.5 0 1 1 4.9 0c.1.5.5.9 1 1 .3.1.6 0 .9-.3a1 1 0 0 1 1.4 0z" />
    </Icon>
  );
}

export function IconBook(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M2.5 5.7C5.5 4.6 8.7 4.7 12 6.7c3.3-2 6.5-2.1 9.5-1V19c-3-1.1-6.2-1-9.5 1-3.3-2-6.5-2.1-9.5-1z" />
      <path d="M12 6.7V20" />
    </Icon>
  );
}

export function IconChart(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M4 20v-8" />
      <path d="M10 20V5" />
      <path d="M16 20v-6" />
      <path d="M22 20H2" />
    </Icon>
  );
}

export function IconUsers(props: IconProps) {
  return (
    <Icon {...props}>
      <circle cx="9" cy="8" r="3.2" />
      <path d="M2.5 20c0-3.3 2.9-5.5 6.5-5.5s6.5 2.2 6.5 5.5" />
      <path d="M16 5.2a3.2 3.2 0 0 1 0 5.8" />
      <path d="M18 14.8c2.1.7 3.5 2.4 3.5 5.2" />
    </Icon>
  );
}

export function IconCpu(props: IconProps) {
  return (
    <Icon {...props}>
      <rect x="6" y="6" width="12" height="12" rx="2" />
      <rect x="9.6" y="9.6" width="4.8" height="4.8" rx="1" />
      <path d="M9 2.5V6M15 2.5V6M9 18v3.5M15 18v3.5M2.5 9H6M2.5 15H6M18 9h3.5M18 15h3.5" />
    </Icon>
  );
}

export function IconChevronRight(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="m9 5 7 7-7 7" />
    </Icon>
  );
}

export function IconChevronLeft(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="m15 5-7 7 7 7" />
    </Icon>
  );
}

export function IconUndo(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M3.5 12a8.5 8.5 0 1 0 2.8-6.3L3 8.5" />
      <path d="M3 3.5v5h5" />
    </Icon>
  );
}

export function IconFlip(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="m8 3.5-4 4 4 4" />
      <path d="M4 7.5h16" />
      <path d="m16 20.5 4-4-4-4" />
      <path d="M20 16.5H4" />
    </Icon>
  );
}

export function IconFlag(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M5 21V4" />
      <path d="M5 4h11l-2 4 2 4H5" />
    </Icon>
  );
}

export function IconHint(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M9 18h6" />
      <path d="M10 21h4" />
      <path d="M12 3a6 6 0 0 0-4 10.5c.7.7 1 1.5 1 2.5h6c0-1 .3-1.8 1-2.5A6 6 0 0 0 12 3z" />
    </Icon>
  );
}

export function IconCheck(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="m5 12.5 4.5 4.5L19 7" />
    </Icon>
  );
}

export function IconRefresh(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M20.5 12a8.5 8.5 0 1 1-2.5-6" />
      <path d="M20.5 3.5v5h-5" />
    </Icon>
  );
}

export function IconCrown(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M3 18h18" />
      <path d="M4 15 2.5 7.5 8 11l4-7 4 7 5.5-3.5L20 15z" />
    </Icon>
  );
}

export function IconSpark(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z" />
      <path d="M19 16.5l.7 2 2 .7-2 .7-.7 2-.7-2-2-.7 2-.7z" />
    </Icon>
  );
}

export function IconArrowRight(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M4 12h15" />
      <path d="m13 6 6 6-6 6" />
    </Icon>
  );
}
