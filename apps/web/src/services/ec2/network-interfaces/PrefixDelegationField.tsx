import { AssignmentField } from './AssignmentField';
import type { PrefixDraft, PrefixErrors, PrefixFamily } from './prefix-drafts';

const PREFIX_PLACEHOLDERS: Record<PrefixFamily, string> = {
  IPv4: '172.31.0.16/28',
  IPv6: '2001:db8:0:0:1::/80',
};

interface PrefixDelegationFieldProps {
  family: PrefixFamily;
  draft: PrefixDraft;
  /** Left out until the form is submitted. */
  errors?: PrefixErrors;
  /** Says why no prefix can be assigned, and turns the choices off. */
  blockedText?: string;
  onChange: (draft: PrefixDraft) => void;
}

/** "IPv4 prefix delegation" and "IPv6 prefix delegation": a number of prefixes, or named ones. */
export function PrefixDelegationField({
  family,
  draft: { prefixes, ...choice },
  errors,
  blockedText,
  onChange,
}: PrefixDelegationFieldProps) {
  return (
    <AssignmentField
      label={`${family} prefix delegation`}
      description={`The ${family} prefixes to assign to the network interface.`}
      family={family}
      unit="prefix"
      placeholder={PREFIX_PLACEHOLDERS[family]}
      draft={{ ...choice, values: prefixes }}
      errors={errors && { count: errors.count, values: errors.prefixes }}
      blockedText={blockedText}
      onChange={({ values, ...changed }) => onChange({ ...changed, prefixes: values })}
    />
  );
}
