interface PieceImageProps {
  type: string;
  color: "w" | "b";
  className?: string;
  alt?: string;
}

export function pieceSrc(type: string, color: "w" | "b"): string {
  const env = (import.meta as unknown as { env?: { BASE_URL?: string } }).env;
  const raw = env?.BASE_URL ?? "/";
  const base = raw.endsWith("/") ? raw : `${raw}/`;
  return `${base}pieces/cburnett/${color}${type.toUpperCase()}.svg`;
}

export default function PieceImage({ type, color, className, alt = "" }: PieceImageProps) {
  return (
    <img
      className={className ? `piece ${className}` : "piece"}
      src={pieceSrc(type, color)}
      alt={alt}
      draggable={false}
      onContextMenu={(event) => event.preventDefault()}
    />
  );
}
