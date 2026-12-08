interface ArrowProps {
  direction?: "right" | "down";
}

export function Arrow({ direction = "right" }: ArrowProps) {
  return (
    <svg
      aria-hidden="true"
      className={direction === "down" ? "rotate-90" : ""}
      fill="none"
      viewBox="0 0 24 24"
    >
      <path d="M5 12h14M14 7l5 5-5 5" stroke="currentColor" strokeLinecap="round" />
    </svg>
  );
}