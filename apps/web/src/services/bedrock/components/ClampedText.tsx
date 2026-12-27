import './clamped-text.css';

/** Text of a table cell, cut after four lines. Show it whole somewhere else, such as in Edit. */
export function ClampedText({ children }: { children: string }) {
  return <div className="bedrock-clamped-text">{children}</div>;
}
