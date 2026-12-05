const CARET_SIZE = 12;

/** The console's top bar menus use a 12px filled caret, smaller than Cloudscape's icons. */
export function CaretIcon() {
  return (
    <svg
      width={CARET_SIZE}
      height={CARET_SIZE}
      viewBox="0 0 12 12"
      fill="currentColor"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M2 4h8L6 9z" />
    </svg>
  );
}
