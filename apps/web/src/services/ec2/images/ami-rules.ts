import { DEFAULT_ACCOUNT_ID } from '../../../config';
import type { ImageSummary } from './images-types';

// EC2 limits for AMI names and descriptions, also enforced by the emulator
export const MIN_AMI_NAME_LENGTH = 3;
export const MAX_AMI_NAME_LENGTH = 128;
export const MAX_AMI_DESCRIPTION_LENGTH = 255;
const AMI_NAME_CHARACTERS = /^[A-Za-z0-9 ()[\]./\-'@_]*$/;
const ACCOUNT_ID_PATTERN = /^\d{12}$/;

export const AMI_NAME_CONSTRAINT = `Must be ${MIN_AMI_NAME_LENGTH}-${MAX_AMI_NAME_LENGTH} characters. Valid characters are letters, numbers, spaces and ( ) [ ] . / - ' @ _`;

/** Only the account's own AMIs can be deregistered, shared or tagged; Amazon's cannot. */
export function isOwnImage(image: ImageSummary): boolean {
  return image.ownerId === DEFAULT_ACCOUNT_ID;
}

export const LAUNCH_DISABLED_REASON =
  "You can't launch instances from a disabled AMI. Enable it first.";

/** EC2 starts no instance from a disabled AMI. */
export function isDisabledImage(image: ImageSummary): boolean {
  return image.state === 'disabled';
}

export function amiNameError(name: string): string | undefined {
  if (name.trim().length === 0) return 'Enter a name for the AMI.';
  if (name.length < MIN_AMI_NAME_LENGTH || name.length > MAX_AMI_NAME_LENGTH) {
    return `The name must be ${MIN_AMI_NAME_LENGTH}-${MAX_AMI_NAME_LENGTH} characters long.`;
  }
  return AMI_NAME_CHARACTERS.test(name)
    ? undefined
    : "The name can contain only letters, numbers, spaces and ( ) [ ] . / - ' @ _";
}

export function amiDescriptionError(description: string): string | undefined {
  return description.length > MAX_AMI_DESCRIPTION_LENGTH
    ? `The description can have up to ${MAX_AMI_DESCRIPTION_LENGTH} characters.`
    : undefined;
}

export function accountIdError(accountId: string): string | undefined {
  return ACCOUNT_ID_PATTERN.test(accountId.trim())
    ? undefined
    : 'Enter a 12-digit AWS account ID without hyphens.';
}
