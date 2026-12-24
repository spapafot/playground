interface OptionalLabelProps {
  text: string;
}

/** The label of a field or a section that can stay empty, in the way of the console. */
export function OptionalLabel({ text }: OptionalLabelProps) {
  return (
    <span>
      {text} - <i>optional</i>
    </span>
  );
}
