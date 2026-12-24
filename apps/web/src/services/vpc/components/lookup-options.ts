import type { SelectProps } from '@cloudscape-design/components/select';

/** Keeps a saved value visible after what it names is deleted. */
export function withCurrentValue(
  options: SelectProps.Option[],
  value: string | null,
  isLoaded: boolean,
): SelectProps.Option[] {
  const isKnown = value === null || options.some((option) => option.value === value);
  return isKnown || !isLoaded ? options : [{ value, label: value }, ...options];
}
