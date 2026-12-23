import { afterEach, describe, expect, it, vi } from 'vitest';

import { focusInvalidField } from './focus-invalid-field';

/** More frames than the helper may ask for, so a test that reaches it found an endless search. */
const FRAME_LIMIT = 1000;

function createForm(): { form: HTMLFormElement; button: HTMLButtonElement } {
  const form = document.createElement('form');
  form.innerHTML = '<input name="name" /><input name="size" /><button>Create</button>';
  document.body.append(form);
  const button = form.querySelector('button')!;
  button.focus();
  return { form, button };
}

function nextFrame(): Promise<void> {
  return new Promise((resolve) => {
    requestAnimationFrame(() => resolve());
  });
}

describe('focusInvalidField', () => {
  afterEach(() => document.body.replaceChildren());

  it('should focus the field when its error renders some frames after the call', async () => {
    // Arrange
    const { form, button } = createForm();
    const size = form.querySelector<HTMLInputElement>('[name="size"]')!;

    // Act
    focusInvalidField(form);
    await nextFrame();
    await nextFrame();
    expect(button).toHaveFocus();
    size.setAttribute('aria-invalid', 'true');

    // Assert
    await vi.waitFor(() => expect(size).toHaveFocus());
  });

  it('should stop looking and leave the focus when no field gets an error', () => {
    // Arrange
    const { form, button } = createForm();
    const frames: FrameRequestCallback[] = [];
    vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) =>
      frames.push(callback),
    );

    // Act
    focusInvalidField(form);
    let framesRun = 0;
    while (frames.length > 0 && framesRun < FRAME_LIMIT) {
      frames.shift()!(framesRun);
      framesRun += 1;
    }

    // Assert
    expect(frames).toHaveLength(0);
    expect(framesRun).toBeLessThan(FRAME_LIMIT);
    expect(button).toHaveFocus();
  });
});
