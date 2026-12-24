import FormField from '@cloudscape-design/components/form-field';
import { render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

describe('text queries', () => {
  it('should find an error once, also after Cloudscape has announced it', async () => {
    // Arrange
    const errorText = 'Enter a name.';
    render(<FormField label="Name" errorText={errorText} />);

    // Act
    await waitFor(() =>
      expect(document.querySelector('[aria-live][aria-atomic]')).toHaveTextContent(errorText),
    );

    // Assert
    expect(screen.getByText(errorText)).toBeVisible();
  });
});
