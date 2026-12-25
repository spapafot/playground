import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { RateField } from './ScheduleExpressionFields';

describe('RateField', () => {
  it('should give the value and the unit a name and an ID of their own', () => {
    // Act
    render(<RateField rate={{ value: '5', unit: 'minutes' }} onChange={() => {}} />);

    // Assert
    const value = screen.getByRole('spinbutton', { name: 'Rate value' });
    const unit = screen.getByRole('button', { name: /^Rate unit/ });
    expect(value.id).not.toBe('');
    expect(unit.id).not.toBe('');
    expect(unit.id).not.toBe(value.id);
  });
});
