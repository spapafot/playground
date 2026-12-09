import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { ApiError } from '../../../api/client';
import { ErrorState, LoadingState, UnsupportedState } from './States';

describe('UnsupportedState', () => {
  it('should explain that the emulator lacks the operation when no text is given', () => {
    // Arrange / Act
    render(<UnsupportedState />);

    // Assert
    expect(screen.getByText('Not supported by the emulator')).toBeInTheDocument();
    expect(screen.getByText(/does not implement yet/)).toBeInTheDocument();
  });
});

describe('ErrorState', () => {
  it('should show the message and retry when Retry is clicked', async () => {
    // Arrange
    const user = userEvent.setup();
    const onRetry = vi.fn();
    render(<ErrorState error={new Error('Network down')} onRetry={onRetry} />);

    // Act
    await user.click(screen.getByRole('button', { name: 'Retry' }));

    // Assert
    expect(screen.getByText('Network down')).toBeInTheDocument();
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it('should show the unsupported state when the API answers 501', () => {
    // Arrange / Act
    render(<ErrorState error={new ApiError(501, 'UNSUPPORTED', 'Not implemented')} />);

    // Assert
    expect(screen.getByText('Not supported by the emulator')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Retry' })).not.toBeInTheDocument();
  });
});

describe('LoadingState', () => {
  it('should announce its text', () => {
    // Arrange / Act
    render(<LoadingState text="Loading apps" />);

    // Assert
    expect(screen.getByRole('status')).toHaveTextContent('Loading apps');
  });
});
