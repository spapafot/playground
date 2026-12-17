/** "Description - optional", as the console labels fields that can stay empty. */
export function OptionalLabel({ children }: { children: string }) {
  return (
    <span>
      {children} - <i>optional</i>
    </span>
  );
}
