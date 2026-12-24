/** The transit gateway operations take "enable" and "disable" instead of booleans. */
export function toSupportValue(isEnabled: boolean): 'enable' | 'disable' {
  return isEnabled ? 'enable' : 'disable';
}

/** Undefined for an option that a change leaves out, which EC2 then keeps. */
export function toSupportChange(isEnabled: boolean | undefined): 'enable' | 'disable' | undefined {
  return isEnabled === undefined ? undefined : toSupportValue(isEnabled);
}

export function isSupported(value: string | undefined): boolean {
  return value === 'enable';
}
