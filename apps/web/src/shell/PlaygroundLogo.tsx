import { PRODUCT_NAME } from '../config';

const LOGO_SIZE = 24;

/** Original wordmark: a cloud outline holding a "local" dot, followed by the product name. */
export function PlaygroundLogo() {
  return (
    <span className="playground-logo">
      <svg
        width={LOGO_SIZE}
        height={LOGO_SIZE}
        viewBox="0 0 24 24"
        fill="none"
        aria-hidden="true"
        focusable="false"
      >
        <path
          d="M7 18.5a4 4 0 0 1-.6-7.95 5.75 5.75 0 0 1 11.1.95A3.5 3.5 0 0 1 17.25 18.5z"
          stroke="currentColor"
          strokeWidth="1.75"
          strokeLinejoin="round"
        />
        <circle cx="12" cy="14" r="1.75" className="playground-logo-dot" />
      </svg>
      <span className="playground-logo-text">{PRODUCT_NAME}</span>
    </span>
  );
}
