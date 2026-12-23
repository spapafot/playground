/** About half a second, enough for a slow page to show the message. */
const MAX_FRAMES = 30;

/**
 * Moves the focus to the first field with an error, once its message shows. For what the API finds
 * in a form: its answer comes after the submit, when the field can be far above the button. The
 * message can render some frames after the call, so it looks again until the field is there.
 */
export function focusInvalidField(form: HTMLElement, framesLeft = MAX_FRAMES): void {
  requestAnimationFrame(() => {
    const field = form.querySelector<HTMLElement>('[aria-invalid="true"]');
    if (field) field.focus();
    else if (framesLeft > 0) focusInvalidField(form, framesLeft - 1);
  });
}
