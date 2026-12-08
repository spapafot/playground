import type { DeploymentInput, DeploymentSettings } from '../clusters/clusters-types';

const SERVICE_NAME_PATTERN = /^[a-zA-Z0-9_-]{1,255}$/;
const WHOLE_NUMBER = /^\d+$/;
const MAX_DESIRED_TASKS = 10_000;
const MAX_PERCENT = 1000;

export const SERVICE_NAME_CONSTRAINT =
  'Up to 255 letters (uppercase and lowercase), numbers, hyphens, and underscores are allowed.';

/** The rolling deployment settings of Create service and Update service. */
export interface DeploymentValues {
  desiredCount: string;
  minimumHealthyPercent: string;
  maximumPercent: string;
  circuitBreaker: boolean;
  rollback: boolean;
}

export interface DeploymentErrors {
  desiredCount: string | null;
  minimumHealthyPercent: string | null;
  maximumPercent: string | null;
}

export const DEFAULT_DEPLOYMENT: DeploymentValues = {
  desiredCount: '1',
  minimumHealthyPercent: '100',
  maximumPercent: '200',
  circuitBreaker: true,
  rollback: true,
};

export function validateServiceName(name: string): string | null {
  if (!name) return 'Enter a service name.';
  return SERVICE_NAME_PATTERN.test(name) ? null : SERVICE_NAME_CONSTRAINT;
}

function wholeNumberError(value: string, max: number): string | null {
  if (!WHOLE_NUMBER.test(value.trim())) return 'Enter a whole number.';
  return Number(value) > max ? `Enter a number up to ${max}.` : null;
}

export function validateDeployment(values: DeploymentValues): DeploymentErrors {
  const maximumError = wholeNumberError(values.maximumPercent, MAX_PERCENT);
  const minimumError = wholeNumberError(values.minimumHealthyPercent, MAX_PERCENT);
  const isBelowMinimum =
    !maximumError &&
    !minimumError &&
    Number(values.maximumPercent) < Number(values.minimumHealthyPercent);
  return {
    desiredCount: wholeNumberError(values.desiredCount, MAX_DESIRED_TASKS),
    minimumHealthyPercent: minimumError,
    maximumPercent: isBelowMinimum
      ? 'Max running tasks must be at least Min running tasks.'
      : maximumError,
  };
}

export function hasDeploymentErrors(errors: DeploymentErrors): boolean {
  return Object.values(errors).some((error) => error !== null);
}

export function toDeploymentInput(values: DeploymentValues): DeploymentInput {
  return {
    minimumHealthyPercent: Number(values.minimumHealthyPercent),
    maximumPercent: Number(values.maximumPercent),
    circuitBreaker: { enable: values.circuitBreaker, rollback: values.rollback },
  };
}

export function fromDeploymentSettings(
  desiredCount: number,
  settings: DeploymentSettings,
): DeploymentValues {
  return {
    desiredCount: String(desiredCount),
    minimumHealthyPercent: String(settings.minimumHealthyPercent ?? 100),
    maximumPercent: String(settings.maximumPercent ?? 200),
    circuitBreaker: settings.circuitBreaker.enable,
    rollback: settings.circuitBreaker.rollback,
  };
}
