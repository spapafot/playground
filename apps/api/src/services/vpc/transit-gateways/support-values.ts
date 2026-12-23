/** The transit gateway operations take "enable" and "disable" instead of booleans. */
export function toSupportValue(isEnabled: boolean): 'enable' | 'disable' {
  return isEnabled ? 'enable' : 'disable';
}

export function isSupported(value: string | undefined): boolean {
  return value === 'enable';
}
