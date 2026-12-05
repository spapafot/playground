import { defaultStandardOutput } from '../build-assess-format';
import type { ProjectInput, StandardOutputSettings } from '../build-assess-types';

export const MAX_NAME_LENGTH = 128;
export const MAX_PROJECT_DESCRIPTION_LENGTH = 300;
// Bedrock Data Automation's pattern for project and blueprint names
const NAME_PATTERN = /^[a-zA-Z0-9-_]+$/;

export const NAME_CONSTRAINT = 'Up to 128 letters, numbers, hyphens and underscores.';

export interface ProjectFormValues {
  name: string;
  description: string;
  standardOutput: StandardOutputSettings;
  blueprintArns: string[];
}

export interface ProjectFormErrors {
  name: string | null;
  description: string | null;
  granularity: string | null;
  textFormats: string | null;
}

export function initialProjectValues(blueprintArns: string[] = []): ProjectFormValues {
  return { name: '', description: '', standardOutput: defaultStandardOutput(), blueprintArns };
}

/** For project and blueprint names. */
export function validateName(name: string, resourceLabel: string): string | null {
  if (!name) return `Enter a ${resourceLabel} name.`;
  if (name.length > MAX_NAME_LENGTH || !NAME_PATTERN.test(name)) return NAME_CONSTRAINT;
  return null;
}

export function validateProjectForm(values: ProjectFormValues): ProjectFormErrors {
  const { document } = values.standardOutput;
  return {
    name: validateName(values.name, 'project'),
    description:
      values.description.length > MAX_PROJECT_DESCRIPTION_LENGTH
        ? 'The description can have up to 300 characters.'
        : null,
    granularity: document.granularity.length === 0 ? 'Choose at least one granularity.' : null,
    textFormats: document.textFormats.length === 0 ? 'Choose at least one output format.' : null,
  };
}

export function hasProjectFormErrors(errors: ProjectFormErrors): boolean {
  return Object.values(errors).some((error) => error !== null);
}

export function toProjectInput(values: ProjectFormValues): ProjectInput {
  return {
    description: values.description.trim() || undefined,
    standardOutput: values.standardOutput,
    blueprintArns: values.blueprintArns,
  };
}
