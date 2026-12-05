/** The console's "Label - optional" heading, with "optional" in italics. */
export function OptionalHeading({ text }: { text: string }) {
  return (
    <>
      {text} - <i>optional</i>
    </>
  );
}
