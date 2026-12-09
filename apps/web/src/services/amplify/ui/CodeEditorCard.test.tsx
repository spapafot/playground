import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { CodeEditorCard } from './CodeEditorCard';

describe('CodeEditorCard', () => {
  it('should show the file name and pass edits to onChange', async () => {
    // Arrange
    const onChange = vi.fn();
    render(
      <CodeEditorCard
        fileName="redirects.json"
        language="json"
        value="[]"
        onChange={onChange}
        ariaLabel="Rewrites and redirects JSON"
      />,
    );
    const editor = await screen.findByRole('textbox', { name: 'Rewrites and redirects JSON' });

    // Act
    fireEvent.change(editor, { target: { value: '[{}]' } });

    // Assert
    expect(screen.getByText('redirects.json')).toBeInTheDocument();
    expect(onChange).toHaveBeenCalledWith('[{}]');
  });

  it('should be read-only when it has no onChange', async () => {
    // Arrange / Act
    render(
      <CodeEditorCard
        fileName="amplify.yml"
        language="yaml"
        value="version: 1"
        ariaLabel="Build spec"
      />,
    );

    // Assert
    expect(await screen.findByRole('textbox', { name: 'Build spec' })).toHaveAttribute('readonly');
  });
});
