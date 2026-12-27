import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { FormModal } from './FormModal';

const DIALOG = { header: 'Edit', saving: false, onSave: () => {}, onDismiss: () => {} };

describe('FormModal', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('should show and replace the error of a save where scrolling returns a promise', () => {
    // Arrange: current browsers return a promise, which an effect must not hand to React
    const scrollIntoView = vi
      .spyOn(Element.prototype, 'scrollIntoView')
      .mockImplementation(() => Promise.resolve() as unknown as void);
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
    const { rerender, unmount } = render(
      <FormModal {...DIALOG} error={{ type: 'error', header: 'Failed', content: 'Too small.' }}>
        Form
      </FormModal>,
    );

    // Act
    rerender(
      <FormModal {...DIALOG} error={{ type: 'error', header: 'Failed', content: 'Too large.' }}>
        Form
      </FormModal>,
    );

    // Assert
    expect(screen.getByRole('alert')).toHaveTextContent('Too large.');
    expect(scrollIntoView).toHaveBeenCalledTimes(2);
    unmount();
    expect(consoleError).not.toHaveBeenCalled();
  });

  it('should save once for a double click, and again for a later click', async () => {
    // Arrange
    const user = userEvent.setup();
    const onSave = vi.fn();
    render(
      <FormModal {...DIALOG} onSave={onSave}>
        Form
      </FormModal>,
    );
    const saveButton = screen.getByRole('button', { name: 'Save changes' });

    // Act
    await user.dblClick(saveButton);
    const savesOfDoubleClick = onSave.mock.calls.length;
    await user.click(saveButton);

    // Assert
    expect(savesOfDoubleClick).toBe(1);
    expect(onSave).toHaveBeenCalledTimes(2);
  });
});
