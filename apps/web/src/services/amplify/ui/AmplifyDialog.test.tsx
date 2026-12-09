import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState, type ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';

import { AmplifyDialog } from './AmplifyDialog';

function DialogHarness({
  onClose,
  children,
  width,
}: {
  onClose: () => void;
  children?: ReactNode;
  width?: number;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>
        Open dialog
      </button>
      <AmplifyDialog
        open={open}
        heading="Delete app"
        onClose={() => {
          onClose();
          setOpen(false);
        }}
        footer={<button type="button">Cancel</button>}
        width={width}
      >
        {children ?? <p>This deletes the app.</p>}
      </AmplifyDialog>
    </>
  );
}

describe('AmplifyDialog', () => {
  it('should render nothing when it is closed', () => {
    // Arrange / Act
    render(<DialogHarness onClose={vi.fn()} />);

    // Assert
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('should fit its content up to 700 px wide, as the console dialog does', async () => {
    // Arrange
    const user = userEvent.setup();
    render(<DialogHarness onClose={vi.fn()} />);

    // Act
    await user.click(screen.getByRole('button', { name: 'Open dialog' }));

    // Assert
    const dialog = screen.getByRole('dialog', { name: 'Delete app' });
    expect(dialog.style.width).toBe('fit-content');
    expect(dialog.style.maxWidth).toContain('700px');
  });

  it('should keep a set width whatever its content when width is given', async () => {
    // Arrange
    const user = userEvent.setup();
    render(<DialogHarness onClose={vi.fn()} width={590} />);

    // Act
    await user.click(screen.getByRole('button', { name: 'Open dialog' }));

    // Assert
    const dialog = screen.getByRole('dialog', { name: 'Delete app' });
    expect(dialog.style.width).toBe('590px');
    expect(dialog.style.maxWidth).toContain('590px');
  });

  it('should move focus into the dialog when it opens', async () => {
    // Arrange
    const user = userEvent.setup();
    render(<DialogHarness onClose={vi.fn()} />);

    // Act
    await user.click(screen.getByRole('button', { name: 'Open dialog' }));

    // Assert
    const dialog = await screen.findByRole('dialog', { name: 'Delete app' });
    expect(dialog).toHaveClass('amplify-dialog');
    expect(screen.getByRole('button', { name: 'Dismiss dialog' })).toHaveFocus();
  });

  it('should focus the element marked data-autofocus when there is one', async () => {
    // Arrange
    const user = userEvent.setup();
    render(
      <DialogHarness onClose={vi.fn()}>
        <input aria-label="Confirm name" data-autofocus />
      </DialogHarness>,
    );

    // Act
    await user.click(screen.getByRole('button', { name: 'Open dialog' }));

    // Assert
    expect(await screen.findByRole('textbox', { name: 'Confirm name' })).toHaveFocus();
  });

  it('should close and return focus to the opener when Escape is pressed', async () => {
    // Arrange
    const user = userEvent.setup();
    const onClose = vi.fn();
    render(<DialogHarness onClose={onClose} />);
    const opener = screen.getByRole('button', { name: 'Open dialog' });
    await user.click(opener);
    await screen.findByRole('dialog');

    // Act
    await user.keyboard('{Escape}');

    // Assert
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(opener).toHaveFocus();
  });

  it('should close when the dismiss button is clicked', async () => {
    // Arrange
    const user = userEvent.setup();
    const onClose = vi.fn();
    render(<DialogHarness onClose={onClose} />);
    await user.click(screen.getByRole('button', { name: 'Open dialog' }));

    // Act
    await user.click(await screen.findByRole('button', { name: 'Dismiss dialog' }));

    // Assert
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});
