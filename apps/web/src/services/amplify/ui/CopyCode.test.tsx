import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { CopyCode } from './CopyCode';

describe('CopyCode', () => {
  it('should copy the value and announce it when the copy button is clicked', async () => {
    // Arrange
    const user = userEvent.setup();
    const writeText = vi.spyOn(navigator.clipboard, 'writeText');
    render(<CopyCode label="App ID:" value="d1abc" />);
    const button = screen.getByRole('button', { name: 'Copy App ID' });

    // Act
    await user.click(button);

    // Assert
    expect(writeText).toHaveBeenCalledWith('d1abc');
    expect(button).toHaveAttribute('title', 'Copy to clipboard');
    expect(screen.getByRole('status')).toHaveTextContent('Copied');
  });

  it('should announce a failure when the clipboard refuses the copy', async () => {
    // Arrange
    const user = userEvent.setup();
    vi.spyOn(navigator.clipboard, 'writeText').mockRejectedValue(new Error('Denied'));
    render(<CopyCode value="d1abc" />);

    // Act
    await user.click(screen.getByRole('button', { name: 'Copy to clipboard' }));

    // Assert
    expect(screen.getByRole('status')).toHaveTextContent('Copy failed');
  });
});
