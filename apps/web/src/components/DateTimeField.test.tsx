import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { DateTimeField } from './DateTimeField';

describe('DateTimeField', () => {
  it('should give the date and the time a name and an ID of their own', () => {
    // Act
    render(
      <DateTimeField
        label="Start"
        value={{ date: '2027-01-31', time: '10:00:00' }}
        onChange={() => {}}
      />,
    );

    // Assert
    const date = screen.getByRole('textbox', { name: 'Start: date' });
    const time = screen.getByRole('textbox', { name: 'Start: time' });
    expect(date.id).not.toBe('');
    expect(time.id).not.toBe('');
    expect(time.id).not.toBe(date.id);
  });
});
