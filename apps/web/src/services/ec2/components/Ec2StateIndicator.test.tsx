import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { Ec2StateIndicator, stateIndicatorType } from './Ec2StateIndicator';

describe('Ec2StateIndicator', () => {
  it.each([
    ['running', 'Running'],
    ['stopped', 'Stopped'],
    ['shutting-down', 'Shutting-down'],
    ['in-use', 'In-use'],
  ])('should label "%s" as "%s"', (state, label) => {
    // Act
    render(<Ec2StateIndicator state={state} />);

    // Assert
    expect(screen.getByText(label)).toBeInTheDocument();
  });

  it('should use the label override and show "-" without a state', () => {
    // Act
    render(
      <>
        <Ec2StateIndicator state="available" label="Available now" />
        <Ec2StateIndicator state={null} />
      </>,
    );

    // Assert
    expect(screen.getByText('Available now')).toBeInTheDocument();
    expect(screen.getByText('-')).toBeInTheDocument();
  });
});

describe('stateIndicatorType', () => {
  it('should map instance and resource states to the console icons', () => {
    expect(stateIndicatorType('running')).toBe('success');
    expect(stateIndicatorType('pending')).toBe('pending');
    expect(stateIndicatorType('stopping')).toBe('pending');
    expect(stateIndicatorType('stopped')).toBe('stopped');
    expect(stateIndicatorType('terminated')).toBe('stopped');
    expect(stateIndicatorType('completed')).toBe('success');
    expect(stateIndicatorType('creating')).toBe('in-progress');
    expect(stateIndicatorType('error')).toBe('error');
    expect(stateIndicatorType('Available')).toBe('success');
    expect(stateIndicatorType('something-new')).toBe('info');
  });
});
