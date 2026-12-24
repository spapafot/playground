import type { FlashbarProps } from '@cloudscape-design/components/flashbar';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { NotificationList } from './NotificationList';

const deleted: FlashbarProps.MessageDefinition = {
  id: 'deleted',
  type: 'success',
  content: '2 rules were deleted.',
};
const failed: FlashbarProps.MessageDefinition = {
  id: 'failed',
  type: 'error',
  content: 'Failed to delete 1 rule.',
};
const saved: FlashbarProps.MessageDefinition = {
  id: 'saved',
  type: 'success',
  content: 'The bus was saved.',
};

const refused: FlashbarProps.MessageDefinition = {
  id: 'refused',
  type: 'error',
  content: 'The policy was refused.',
};

describe('NotificationList', () => {
  it('should show the success and both failures of one action', () => {
    // Act
    render(<NotificationList items={[deleted, failed, refused]} />);

    // Assert
    expect(screen.getByText('2 rules were deleted.')).toBeVisible();
    expect(screen.getByText('Failed to delete 1 rule.')).toBeVisible();
    expect(screen.getByText('The policy was refused.')).toBeVisible();
    expect(screen.queryByRole('button', { name: 'View all notifications' })).toBeNull();
  });

  it('should fold four messages into a bar that opens them', async () => {
    // Arrange
    const user = userEvent.setup();
    render(<NotificationList items={[saved, deleted, refused, failed]} />);
    expect(screen.queryByText('Failed to delete 1 rule.')).toBeNull();

    // Act
    await user.click(screen.getByRole('button', { name: /View all notifications/ }));

    // Assert
    expect(screen.getByText('The bus was saved.')).toBeVisible();
    expect(screen.getByText('Failed to delete 1 rule.')).toBeVisible();
  });
});
