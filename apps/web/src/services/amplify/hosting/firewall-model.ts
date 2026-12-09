import type { FirewallInput, FirewallListAction, FirewallSettings } from './hosting-types';

export const FIREWALL_DESCRIPTION =
  'Amplify uses the AWS Web Application Firewall (WAF) service to provide firewall protections ' +
  'for our customers.';

const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
/** Region codes Intl knows that are not countries WAF geo matching takes. */
const NOT_COUNTRIES = new Set(['EU', 'EZ', 'QO', 'UN', 'XA', 'XB', 'ZZ']);
const IPV4_CIDR = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})\/(\d{1,2})$/;
const IPV6_CIDR = /^[0-9A-Fa-f:.]+\/(\d{1,3})$/;
const MAX_IPV4_PREFIX = 32;
const MAX_IPV6_PREFIX = 128;
const MAX_OCTET = 255;

export interface CountryOption {
  code: string;
  name: string;
}

let countryOptions: CountryOption[] | undefined;

/** ISO 3166 alpha-2 countries by English name, from the browser's Intl data. */
export function allCountries(): CountryOption[] {
  if (countryOptions) {
    return countryOptions;
  }
  const names = new Intl.DisplayNames(['en'], { type: 'region', fallback: 'none' });
  const options: CountryOption[] = [];
  for (const first of LETTERS) {
    for (const second of LETTERS) {
      const code = `${first}${second}`;
      const name = NOT_COUNTRIES.has(code) ? undefined : names.of(code);
      if (name && name !== code) {
        options.push({ code, name });
      }
    }
  }
  countryOptions = options.sort((left, right) => left.name.localeCompare(right.name));
  return countryOptions;
}

export function countryName(code: string): string {
  return allCountries().find((country) => country.code === code)?.name ?? code;
}

/** A light check; the API validates every address fully. */
export function isCidr(text: string): boolean {
  const ipv4 = IPV4_CIDR.exec(text);
  if (ipv4) {
    const octets = ipv4.slice(1, 5).map(Number);
    const prefix = Number(ipv4[5]);
    return octets.every((octet) => octet <= MAX_OCTET) && prefix >= 1 && prefix <= MAX_IPV4_PREFIX;
  }
  const ipv6 = IPV6_CIDR.exec(text);
  if (ipv6 && text.includes(':')) {
    const prefix = Number(ipv6[1]);
    return prefix >= 1 && prefix <= MAX_IPV6_PREFIX;
  }
  return false;
}

export function addressLines(text: string): string[] {
  return text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line !== '');
}

export interface FirewallDraft {
  source: 'NEW' | 'EXISTING';
  webAclArn: string;
  amplifyRecommended: boolean;
  restrictDefaultDomain: boolean;
  ipEnabled: boolean;
  ipAction: FirewallListAction;
  addresses: string;
  countryEnabled: boolean;
  countryAction: FirewallListAction;
  countryCodes: string[];
}

export const NEW_FIREWALL_DRAFT: FirewallDraft = {
  source: 'NEW',
  webAclArn: '',
  amplifyRecommended: true,
  restrictDefaultDomain: false,
  ipEnabled: false,
  ipAction: 'BLOCK',
  addresses: '',
  countryEnabled: false,
  countryAction: 'BLOCK',
  countryCodes: [],
};

export function firewallDraft(
  settings: FirewallSettings,
  webAcl: { arn: string; managedByPlayground: boolean } | null,
): FirewallDraft {
  if (!webAcl) {
    return NEW_FIREWALL_DRAFT;
  }
  return {
    source: webAcl.managedByPlayground ? 'NEW' : 'EXISTING',
    webAclArn: webAcl.managedByPlayground ? '' : webAcl.arn,
    amplifyRecommended: settings.amplifyRecommended,
    restrictDefaultDomain: settings.restrictDefaultDomain,
    ipEnabled: settings.ipProtection !== null,
    ipAction: settings.ipProtection?.action ?? 'BLOCK',
    addresses: settings.ipProtection?.addresses.join('\n') ?? '',
    countryEnabled: settings.countryProtection !== null,
    countryAction: settings.countryProtection?.action ?? 'BLOCK',
    countryCodes: settings.countryProtection?.countryCodes ?? [],
  };
}

export interface FirewallErrors {
  webAclArn?: string;
  addresses?: string;
  countryCodes?: string;
}

export function firewallErrors(draft: FirewallDraft): FirewallErrors {
  if (draft.source === 'EXISTING') {
    return draft.webAclArn === '' ? { webAclArn: 'Choose a web ACL.' } : {};
  }
  const errors: FirewallErrors = {};
  if (draft.ipEnabled) {
    const lines = addressLines(draft.addresses);
    const invalid = lines.find((line) => !isCidr(line));
    if (lines.length === 0) {
      errors.addresses = 'Enter at least one IP address range.';
    } else if (invalid) {
      errors.addresses = `${invalid} is not an IPv4 or IPv6 CIDR, such as 192.0.2.0/24.`;
    }
  }
  if (draft.countryEnabled && draft.countryCodes.length === 0) {
    errors.countryCodes = 'Choose at least one country.';
  }
  return errors;
}

export function firewallInput(draft: FirewallDraft): FirewallInput {
  if (draft.source === 'EXISTING') {
    return { source: 'EXISTING', webAclArn: draft.webAclArn };
  }
  return {
    source: 'NEW',
    amplifyRecommended: draft.amplifyRecommended,
    restrictDefaultDomain: draft.restrictDefaultDomain,
    ipProtection: draft.ipEnabled
      ? { action: draft.ipAction, addresses: [...new Set(addressLines(draft.addresses))] }
      : null,
    countryProtection: draft.countryEnabled
      ? { action: draft.countryAction, countryCodes: draft.countryCodes }
      : null,
  };
}
