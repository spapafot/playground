import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { TypedConfirmationModal } from './TypedConfirmationModal';

const FIELD_LABEL = 'To confirm deletion, type "confirm" in the field.';

function renderModal(onConfirm = vi.fn(), onDismiss = vi.fn()) {
  render(
    <TypedConfirmationModal
      visible
      title="Delete queue"
      confirmationText="confirm"
      fieldLabel={FIELD_LABEL}
      confirmLabel="Delete"
      onConfirm={onConfirm}
      onDismiss={onDismiss}
    >
      Are you sure you want to delete the queue orders permanently?
    </TypedConfirmationModal>,
  );
  return { onConfirm, onDismiss };
}

describe('TypedConfirmationModal', () => {
  it('should show the title, the warning and the confirmation word as placeholder', () => {
    // Act
    renderModal();

    // Assert
    expect(screen.getByRole('dialog', { name: 'Delete queue' })).toBeInTheDocument();
    expect(
      screen.getByText('Are you sure you want to delete the queue orders permanently?'),
    ).toBeInTheDocument();
    expect(screen.getByLabelText(FIELD_LABEL)).toHaveAttribute('placeholder', 'confirm');
  });

  it('should keep the confirm button disabled until the typed text matches', async () => {
    // Arrange
    const user = userEvent.setup();
    renderModal();
    const confirmButton = screen.getByRole('button', { name: 'Delete' });
    expect(confirmButton).toBeDisabled();

    // Act
    await user.type(screen.getByLabelText(FIELD_LABEL), 'confir');

    // Assert
    expect(confirmButton).toBeDisabled();
  });

  it('should stay disabled with the right text while something else is missing', async () => {
    const user = userEvent.setup();
    render(
      <TypedConfirmationModal
        visible
        title="Delete queue"
        confirmationText="confirm"
        fieldLabel={FIELD_LABEL}
        confirmLabel="Delete"
        confirmDisabled
        onConfirm={vi.fn()}
        onDismiss={vi.fn()}
      >
        Permit the prerequisite actions.
      </TypedConfirmationModal>,
    );

    await user.type(screen.getByLabelText(FIELD_LABEL), 'confirm');

    expect(screen.getByRole('button', { name: 'Delete' })).toBeDisabled();
  });

  it('should confirm once when the typed text matches and the button is clicked', async () => {
    // Arrange
    const user = userEvent.setup();
    const { onConfirm } = renderModal();
    await user.type(screen.getByLabelText(FIELD_LABEL), 'confirm');

    // Act
    await user.click(screen.getByRole('button', { name: 'Delete' }));

    // Assert
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it('should take the other word too, whatever the case', async () => {
    // Arrange
    const user = userEvent.setup();
    render(
      <TypedConfirmationModal
        visible
        title="Delete queue"
        confirmationText="confirm"
        otherConfirmationText="Orders"
        fieldLabel={FIELD_LABEL}
        confirmLabel="Delete"
        onConfirm={vi.fn()}
        onDismiss={vi.fn()}
      >
        This cannot be undone.
      </TypedConfirmationModal>,
    );
    const field = screen.getByLabelText(FIELD_LABEL);
    const confirmButton = screen.getByRole('button', { name: 'Delete' });
    expect(confirmButton).toBeDisabled();

    // Act and assert
    for (const word of ['orders', 'confirm']) {
      await user.clear(field);
      await user.type(field, word);
      expect(confirmButton).toBeEnabled();
    }
    await user.type(field, 'x');
    expect(confirmButton).toBeDisabled();
  });

  it('should not confirm on Enter while the typed text does not match', async () => {
    // Arrange
    const user = userEvent.setup();
    const { onConfirm } = renderModal();

    // Act
    await user.type(screen.getByLabelText(FIELD_LABEL), 'nope{Enter}');

    // Assert
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it('should dismiss without confirming when Cancel is clicked', async () => {
    // Arrange
    const user = userEvent.setup();
    const { onConfirm, onDismiss } = renderModal();

    // Act
    await user.click(screen.getByRole('button', { name: 'Cancel' }));

    // Assert
    expect(onDismiss).toHaveBeenCalledTimes(1);
    expect(onConfirm).not.toHaveBeenCalled();
  });
});
