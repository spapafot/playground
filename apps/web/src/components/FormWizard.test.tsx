import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';

import { doubleClickNext } from '../test/double-click';
import { FormWizard } from './FormWizard';

const STEPS = ['Details', 'Permissions', 'Review'].map((title) => ({ title, content: title }));

interface TestPageProps {
  onSubmit: () => void;
  onNavigate?: (requestedStepIndex: number) => void;
  firstSavingStepIndex?: number;
}

function TestPage({ onSubmit, onNavigate, firstSavingStepIndex }: TestPageProps) {
  const [activeStepIndex, setActiveStepIndex] = useState(0);
  return (
    <FormWizard
      steps={STEPS}
      activeStepIndex={activeStepIndex}
      firstSavingStepIndex={firstSavingStepIndex}
      submitButtonText="Create"
      i18nStrings={{ nextButton: 'Next' }}
      onNavigate={({ detail }) => {
        onNavigate?.(detail.requestedStepIndex);
        setActiveStepIndex(detail.requestedStepIndex);
      }}
      onSubmit={onSubmit}
    />
  );
}

describe('FormWizard', () => {
  it('should only open the last step for a double click on "Next"', async () => {
    // Arrange
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    render(<TestPage onSubmit={onSubmit} />);
    await user.click(screen.getByRole('button', { name: 'Next' }));

    // Act
    await doubleClickNext('Create');
    const submitsBeforeReview = onSubmit.mock.calls.length;
    await user.dblClick(screen.getByRole('button', { name: 'Create' }));

    // Assert
    expect(submitsBeforeReview).toBe(0);
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });

  it('should stop at an earlier step that saves something', async () => {
    // Arrange
    const onNavigate = vi.fn();
    render(<TestPage onSubmit={vi.fn()} onNavigate={onNavigate} firstSavingStepIndex={1} />);

    // Act
    await doubleClickNext('Next');

    // Assert
    expect(onNavigate.mock.calls).toEqual([[1]]);
  });
});
