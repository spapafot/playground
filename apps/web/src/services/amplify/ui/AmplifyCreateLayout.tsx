import { VisuallyHidden } from '@aws-amplify/ui-react';
import type { ReactNode } from 'react';

import { AmplifyHeader } from './AmplifyHeader';
import { AmplifyRoot } from './AmplifyRoot';
import { Icon } from './Icon';

export interface AmplifyCreateStep {
  label: string;
}

export interface AmplifyCreateLayoutProps {
  steps: readonly AmplifyCreateStep[];
  /** The 0-based index of the step on screen. */
  currentStep: number;
  children: ReactNode;
}

type StepState = 'completed' | 'current' | 'upcoming';

const STEP_STATE_TEXT: Readonly<Record<StepState, string>> = {
  completed: 'completed',
  current: 'current step',
  upcoming: 'not started',
};

function stepState(index: number, currentStep: number): StepState {
  if (index < currentStep) {
    return 'completed';
  }
  return index === currentStep ? 'current' : 'upcoming';
}

/** The console's vertical stepper of Create app (Mantine Stepper on the saved pages). */
export function CreateStepper({ steps, currentStep }: Omit<AmplifyCreateLayoutProps, 'children'>) {
  return (
    <nav aria-label="Steps">
      <ol className="playground-amplify-stepper">
        {steps.map((step, index) => {
          const state = stepState(index, currentStep);
          return (
            <li
              key={step.label}
              className={`playground-amplify-step playground-amplify-step--${state}`}
              aria-current={state === 'current' ? 'step' : undefined}
              data-state={state}
            >
              <span className="playground-amplify-step__icon" aria-hidden="true">
                {state === 'completed' ? (
                  <Icon name="check" size={18} />
                ) : (
                  state === 'upcoming' && index + 1
                )}
              </span>
              <span className="playground-amplify-step__label">
                {step.label}
                <VisuallyHidden>, {STEP_STATE_TEXT[state]}</VisuallyHidden>
              </span>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

/**
 * The frame of the Create app pages: header with "All apps" > "Create new app", the stepper on
 * the left and the form on the right. Includes AmplifyRoot.
 */
export function AmplifyCreateLayout({ steps, currentStep, children }: AmplifyCreateLayoutProps) {
  return (
    <AmplifyRoot>
      <div className="playground-amplify-shell">
        <AmplifyHeader breadcrumbs={[{ text: 'Create new app' }]} />
        <div className="playground-amplify-body playground-amplify-body--create">
          <div className="amplify-app-shell__navbar playground-amplify-stepper-column">
            <CreateStepper steps={steps} currentStep={currentStep} />
          </div>
          <main className="amplify-app-shell__main">
            <div className="playground-amplify-content">{children}</div>
          </main>
        </div>
      </div>
    </AmplifyRoot>
  );
}
