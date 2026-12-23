/**
 * Moves the focus to the first field with an error, once its message shows. For what the API finds
 * in a form: its answer comes after the submit, when the field can be far above the button.
 */
export function focusInvalidField(form: HTMLElement): void {
  requestAnimationFrame(() => form.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus());
}
