import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { FormEvent } from 'react';
import { describe, expect, it, vi } from 'vitest';

import { FormActions } from './FormActions';

describe('FormActions', () => {
  it('should submit once for a double click, and again for a later click', async () => {
    // Arrange
    const user = userEvent.setup();
    const onSubmit = vi.fn((event: FormEvent) => event.preventDefault());
    render(
      <form onSubmit={onSubmit}>
        <FormActions submitLabel="Create volume" onCancel={() => {}} />
      </form>,
    );
    const submitButton = screen.getByRole('button', { name: 'Create volume' });

    // Act
    await user.dblClick(submitButton);
    const submitsOfDoubleClick = onSubmit.mock.calls.length;
    await user.click(submitButton);

    // Assert
    expect(submitsOfDoubleClick).toBe(1);
    expect(onSubmit).toHaveBeenCalledTimes(2);
  });
});
