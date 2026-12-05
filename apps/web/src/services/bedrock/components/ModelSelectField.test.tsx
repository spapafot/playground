import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { mockApi } from '../../../test/test-utils';
import { renderWithProviders } from './bedrock-component-test-utils';
import { ModelSelectField } from './ModelSelectField';

describe('ModelSelectField', () => {
  it('should open the model selector without submitting the surrounding form', async () => {
    // Arrange
    mockApi({ '/api/bedrock/model-options': { body: { models: [], inferenceProfiles: [] } } });
    const onSubmit = vi.fn((event: { preventDefault: () => void }) => event.preventDefault());
    const user = userEvent.setup();
    renderWithProviders(
      <form onSubmit={onSubmit}>
        <ModelSelectField value={null} onChange={vi.fn()} />
      </form>,
    );

    // Act
    await user.click(screen.getByRole('button', { name: 'Select model' }));

    // Assert
    expect(await screen.findByRole('dialog')).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });
});
