/** The console writes "optional" in italics after the label. */
export function OptionalLabel({ text }: { text: string }) {
  return (
    <span>
      {text} - <i>optional</i>
    </span>
  );
}
