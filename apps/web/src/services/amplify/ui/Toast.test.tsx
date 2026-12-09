import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { AmplifyRoot } from './AmplifyRoot';
import { useAmplifyToast } from './Toast';
import { dismissAmplifyToast, showAmplifyToast, TOAST_DURATION_MS } from './toast-store';

function DeleteButton() {
  const toast = useAmplifyToast();
  return (
    <button
      type="button"
      onClick={() => toast.show({ type: 'success', message: 'Successfully deleted my-site' })}
    >
      Delete
    </button>
  );
}

describe('Amplify toast', () => {
  afterEach(() => {
    dismissAmplifyToast();
    vi.useRealTimers();
  });

  it('should keep the toast when the page that showed it unmounts', async () => {
    // Arrange
    const user = userEvent.setup();
    const firstPage = render(
      <AmplifyRoot>
        <DeleteButton />
      </AmplifyRoot>,
    );
    await user.click(screen.getByRole('button', { name: 'Delete' }));
    firstPage.unmount();

    // Act
    render(
      <AmplifyRoot>
        <p>All apps</p>
      </AmplifyRoot>,
    );

    // Assert
    expect(screen.getByRole('status')).toHaveTextContent('Successfully deleted my-site');
  });

  it('should hide the toast after its duration', () => {
    // Arrange
    vi.useFakeTimers();
    render(
      <AmplifyRoot>
        <p>All apps</p>
      </AmplifyRoot>,
    );
    act(() => {
      showAmplifyToast({ type: 'success', message: 'Saved' });
    });
    expect(screen.getByRole('status')).toHaveTextContent('Saved');

    // Act
    act(() => {
      vi.advanceTimersByTime(TOAST_DURATION_MS.success);
    });

    // Assert
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('should announce an error as an alert and close it with the close button', async () => {
    // Arrange
    const user = userEvent.setup();
    render(
      <AmplifyRoot>
        <p>All apps</p>
      </AmplifyRoot>,
    );
    act(() => {
      showAmplifyToast({ type: 'error', message: 'Failed to delete my-site' });
    });
    expect(screen.getByRole('alert')).toHaveTextContent('Failed to delete my-site');

    // Act
    await user.click(screen.getByRole('button', { name: 'Close notification' }));

    // Assert
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('should render the toast once when AmplifyRoot is nested', () => {
    // Arrange / Act
    render(
      <AmplifyRoot>
        <AmplifyRoot>
          <p>All apps</p>
        </AmplifyRoot>
      </AmplifyRoot>,
    );
    act(() => {
      showAmplifyToast({ type: 'success', message: 'Saved' });
    });

    // Assert
    expect(screen.getAllByRole('status')).toHaveLength(1);
  });
});
