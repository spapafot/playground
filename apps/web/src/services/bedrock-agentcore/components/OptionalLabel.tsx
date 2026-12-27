/** The label of a field that can stay empty. */
export function OptionalLabel({ children }: { children: string }) {
  return (
    <>
      {children} - <i>optional</i>
    </>
  );
}
