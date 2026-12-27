import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';

import { DoubleClickGuard } from './DoubleClickGuard';

const LAST_STEP = 2;

function TestWizard({ onSubmit }: { onSubmit: () => void }) {
  const [step, setStep] = useState(0);
  const isLastStep = step === LAST_STEP;
  return (
    <DoubleClickGuard active={isLastStep}>
      <p>Step {step}</p>
      <button onClick={isLastStep ? onSubmit : () => setStep(step + 1)}>Go on</button>
    </DoubleClickGuard>
  );
}

describe('DoubleClickGuard', () => {
  it('should let a double click through until the wizard is on its last step', async () => {
    // Arrange
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    render(<TestWizard onSubmit={onSubmit} />);
    const button = screen.getByRole('button', { name: 'Go on' });

    // Act
    await user.dblClick(button);
    const isOnLastStep = screen.queryByText('Step 2') !== null;
    await user.dblClick(button);

    // Assert
    expect(isOnLastStep).toBe(true);
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });

  it('should drop the second click when the first one opened the last step', async () => {
    // Arrange
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    render(<TestWizard onSubmit={onSubmit} />);
    const button = screen.getByRole('button', { name: 'Go on' });
    await user.click(button);

    // Act
    await user.dblClick(button);

    // Assert
    expect(screen.getByText('Step 2')).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('should not be a flex container around a wizard, which would get narrower than the page', () => {
    // Arrange, act
    render(<TestWizard onSubmit={vi.fn()} />);

    // Assert
    expect(screen.getByRole('button', { name: 'Go on' }).parentElement).not.toHaveStyle({
      display: 'flex',
    });
  });

  it('should give a button the height of its row', () => {
    // Arrange, act
    render(
      <DoubleClickGuard>
        <button>Save</button>
      </DoubleClickGuard>,
    );

    // Assert
    expect(screen.getByRole('button', { name: 'Save' }).parentElement).toHaveStyle({
      display: 'flex',
    });
  });
});
