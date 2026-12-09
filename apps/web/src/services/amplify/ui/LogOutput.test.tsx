import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { LogOutput } from './LogOutput';

describe('LogOutput', () => {
  it('should number the lines of each section from 0', () => {
    // Arrange / Act
    render(
      <LogOutput
        sections={[
          { title: 'Build', lines: ['Cloning repository', 'Build complete'], defaultOpen: true },
          { title: 'Deploy', lines: ['Uploading artifacts'] },
        ]}
      />,
    );

    // Assert
    expect(screen.getByText('Cloning repository').parentElement).toHaveTextContent(
      /^0Cloning repository$/,
    );
    expect(screen.getByText('Build complete').parentElement).toHaveTextContent(/^1Build complete$/);
    expect(screen.getByText('Uploading artifacts').parentElement).toHaveTextContent(
      /^0Uploading artifacts$/,
    );
  });

  it('should open only the sections marked defaultOpen', () => {
    // Arrange / Act
    render(
      <LogOutput
        sections={[
          { title: 'Build', lines: ['a'], defaultOpen: true },
          { title: 'Deploy', lines: ['b'] },
        ]}
      />,
    );

    // Assert
    expect(screen.getByRole('heading', { name: 'Build' }).closest('details')).toHaveAttribute(
      'open',
    );
    expect(screen.getByRole('heading', { name: 'Deploy' }).closest('details')).not.toHaveAttribute(
      'open',
    );
  });

  it('should show the status text of a section', () => {
    // Arrange / Act
    render(
      <LogOutput
        sections={[{ title: 'Build', status: 'success', statusText: '2 seconds', lines: [] }]}
      />,
    );

    // Assert
    expect(screen.getByText('2 seconds')).toHaveClass('amplify-status--success');
  });
});
