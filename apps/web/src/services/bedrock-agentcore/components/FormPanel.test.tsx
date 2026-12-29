import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';

import { FormPanel } from './FormPanel';

function VolumeForm() {
  const [isOpen, setIsOpen] = useState(false);
  const close = () => setIsOpen(false);
  return (
    <>
      <button type="button" onClick={() => setIsOpen(true)}>
        Add volume
      </button>
      {isOpen && (
        <FormPanel header="Volume" onSave={vi.fn()} onDismiss={close}>
          Fields
        </FormPanel>
      )}
    </>
  );
}

describe('FormPanel', () => {
  it('should block the page while it is open and give the focus back', async () => {
    // Arrange
    const user = userEvent.setup();
    render(
      <main>
        <VolumeForm />
      </main>,
    );
    const opener = screen.getByRole('button', { name: 'Add volume' });
    const page = screen.getByRole('main');
    expect(page).not.toHaveAttribute('inert');

    // Act
    await user.click(opener);

    // Assert: the panel itself is outside the blocked part
    expect(page).toHaveAttribute('inert');
    const panel = screen.getByRole('region', { name: 'Volume' });
    expect(page).not.toContainElement(panel);
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(page).not.toHaveAttribute('inert');
    expect(opener).toHaveFocus();
  });

  it('should free the page when the user leaves its form, as the shell keeps the element', async () => {
    const user = userEvent.setup();
    const { rerender } = render(
      <main>
        <VolumeForm />
      </main>,
    );
    await user.click(screen.getByRole('button', { name: 'Add volume' }));
    const page = screen.getByRole('main');
    expect(page).toHaveAttribute('inert');
    rerender(<main />);
    expect(page).toBeInTheDocument();
    expect(page).not.toHaveAttribute('inert');
  });
});
