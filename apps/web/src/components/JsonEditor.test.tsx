import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

// setup.ts replaces this module with the textarea stub that service tests interact with.
import { JsonEditor } from './JsonEditor';

describe('JsonEditor (test stub)', () => {
  it('should report each edit through onChange when the labelled field changes', () => {
    // Arrange
    const onChange = vi.fn();
    render(<JsonEditor value="{}" onChange={onChange} ariaLabel="Event pattern" />);

    // Act
    fireEvent.change(screen.getByLabelText('Event pattern'), {
      target: { value: '{"source": ["app"]}' },
    });

    // Assert
    expect(onChange).toHaveBeenCalledWith('{"source": ["app"]}');
  });

  it('should show the JSON syntax error when the value does not parse', () => {
    // Arrange
    const invalidJson = '{"source": ';

    // Act
    render(<JsonEditor value={invalidJson} onChange={() => {}} ariaLabel="Event pattern" />);

    // Assert
    expect(screen.getByText(/^Invalid JSON: /)).toBeInTheDocument();
  });

  it('should show the given error text instead of the syntax error', () => {
    // Arrange
    const invalidJson = '{"source": ';

    // Act
    render(
      <JsonEditor
        value={invalidJson}
        onChange={() => {}}
        ariaLabel="Event pattern"
        errorText="Event pattern is not valid."
      />,
    );

    // Assert
    expect(screen.getByText('Event pattern is not valid.')).toBeInTheDocument();
    expect(screen.queryByText(/^Invalid JSON: /)).not.toBeInTheDocument();
  });

  it('should show no error when validation is turned off', () => {
    // Arrange
    const invalidJson = '{"source": ';

    // Act
    render(
      <JsonEditor
        value={invalidJson}
        onChange={() => {}}
        ariaLabel="Event pattern"
        validate={false}
      />,
    );

    // Assert
    expect(screen.queryByText(/^Invalid JSON: /)).not.toBeInTheDocument();
  });
});
