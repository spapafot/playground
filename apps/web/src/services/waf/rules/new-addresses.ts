import { findAddressesError, parseLines } from '../sets/addresses';
import type { AddressVersion, NewRule, RuleJson } from '../waf-types';

/** Stands in the rule for the IP set that the API creates with it. */
export const NEW_IP_SET_ARN = 'new-ip-set';
const NAME_SUFFIX = '-addresses';
const NAME_LENGTH_MAX = 128;

/** Addresses that are typed into the rule form instead of choosing an IP set. */
export interface NewAddresses {
  version: AddressVersion;
  /** One on each line. */
  text: string;
}

export const NO_ADDRESSES: Readonly<NewAddresses> = { version: 'IPV4', text: '' };

export function newIpSetName(ruleName: string): string {
  return ruleName.trim().slice(0, NAME_LENGTH_MAX - NAME_SUFFIX.length) + NAME_SUFFIX;
}

export function usesNewIpSet(rule: RuleJson): boolean {
  return JSON.stringify(rule.Statement).includes(`"${NEW_IP_SET_ARN}"`);
}

export function findNewAddressesError({ version, text }: NewAddresses): string | undefined {
  const addresses = parseLines(text);
  return addresses.length === 0
    ? 'Enter at least one IP address.'
    : findAddressesError(addresses, version);
}

export function toNewRule(rule: RuleJson, addresses: NewAddresses | null): NewRule {
  if (!addresses) return { rule };
  const newIpSet = {
    name: newIpSetName(rule.Name),
    addressVersion: addresses.version,
    addresses: parseLines(addresses.text),
  };
  return { rule, newIpSet };
}
