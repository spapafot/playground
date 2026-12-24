import {
  toLaunchSettings,
  toWizardSecurityGroup,
  usesExistingInterface,
} from '../launch/launch-draft';
import type { LaunchForm } from '../launch/use-launch-form';
import type { LaunchSettingsInput, WizardSecurityGroupInput } from './launch-templates-types';

/** EC2's rule, as the emulator words it: 3 to 128 letters, digits and ()./-_ */
const TEMPLATE_NAME_PATTERN = /^[A-Za-z0-9()./_-]{3,128}$/;
export const MAX_VERSION_DESCRIPTION_LENGTH = 255;
export const EMPTY_TEMPLATE_MESSAGE = 'Include at least one setting in the launch template.';

export function validateTemplateName(name: string): string | undefined {
  if (!name) return 'Enter a launch template name.';
  if (!TEMPLATE_NAME_PATTERN.test(name)) {
    return 'Enter a name of 3 to 128 characters: letters, digits and ( ) . / - _';
  }
  return undefined;
}

export function validateVersionDescription(description: string): string | undefined {
  return description.length > MAX_VERSION_DESCRIPTION_LENGTH
    ? 'The description can have up to 255 characters.'
    : undefined;
}

export interface TemplateRequestParts {
  data: LaunchSettingsInput;
  createSecurityGroup?: WizardSecurityGroupInput;
  /** Set when the template would include nothing, which the emulator refuses. */
  emptyError?: string;
}

/** The data and the new security group of a template form. */
export function templateRequestOf(form: LaunchForm, now: Date): TemplateRequestParts {
  const data = toLaunchSettings(form.draft, form.existingInterfaceSubnetId);
  const createSecurityGroup =
    !usesExistingInterface(form.draft) && form.draft.firewall === 'create' && form.groupVpcId
      ? toWizardSecurityGroup(form.draft, form.wizardGroupName, form.groupVpcId, now, form.image)
      : undefined;
  const isEmpty = Object.keys(data).length === 0 && !createSecurityGroup;
  return { data, createSecurityGroup, emptyError: isEmpty ? EMPTY_TEMPLATE_MESSAGE : undefined };
}
