/**
 * Playground's own line drawings for the Bedrock playground: the four modality tiles of the empty
 * playground and the clear (brush) button. Cloudscape has no icons for these.
 */
const STROKE_PROPS = {
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.5,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
} as const;

export function TextModalityIcon() {
  return (
    <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" focusable="false">
      <path d="M4 7h16M4 12h12M4 17h8" {...STROKE_PROPS} />
    </svg>
  );
}

export function AudioModalityIcon() {
  return (
    <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" focusable="false">
      <path d="M4 10v4M8 7v10M12 4v16M16 8v8M20 10v4" {...STROKE_PROPS} />
    </svg>
  );
}

export function ImageModalityIcon() {
  return (
    <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" focusable="false">
      <path d="m3 19 6-9 4 6 3-4 5 7z" {...STROKE_PROPS} />
      <circle cx="17" cy="6" r="2" {...STROKE_PROPS} />
    </svg>
  );
}

export function VideoModalityIcon() {
  return (
    <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" focusable="false">
      <path d="M8 5v14l11-7z" {...STROKE_PROPS} />
    </svg>
  );
}

export function ClearChatIcon() {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true" focusable="false">
      <path
        d="M14.5 1.5 9.5 6.5M7.5 5l3.5 3.5-1.5 1.5c-1 1-3 3-8 5 2-5 4-7 5-8zM5 10.5 6.5 12"
        {...STROKE_PROPS}
      />
    </svg>
  );
}
