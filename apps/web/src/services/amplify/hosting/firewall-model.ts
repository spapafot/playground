import { changedFields } from '../../../utils/changed-fields';
import { reapplyFields } from '../../../utils/edited-form';
import { describeChangeOf, type Protection } from './firewall-warnings';
import type {
  Firewall,
  FirewallInput,
  FirewallListAction,
  FirewallSettings,
} from './hosting-types';

export const FIREWALL_DESCRIPTION =
  'Amplify uses the AWS Web Application Firewall (WAF) service to provide firewall protections ' +
  'for our customers.';

const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
/** Region codes Intl knows that are not countries WAF geo matching takes. */
const NOT_COUNTRIES = new Set('AC CP CQ DG EA EU EZ IC QO TA UN XA XB ZZ'.split(' '));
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

/** Intl also names withdrawn codes, such as DD for Germany. WAF takes only the current one. */
function isCurrentCode(code: string): boolean {
  return new Intl.Locale(`und-${code}`).region === code;
}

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
      if (name && name !== code && isCurrentCode(code)) {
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

export function firewallDraft({ settings, webAcl }: Firewall): FirewallDraft {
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

const NO_SETTINGS: FirewallSettings = {
  amplifyRecommended: false,
  restrictDefaultDomain: false,
  ipProtection: null,
  countryProtection: null,
};

/** The protections of the web ACL that "Create new" writes: the app's own, used or only kept. */
export function ownProtections({
  webAcl,
  settings,
  rules,
  keptWebAcl,
}: Firewall): Pick<Firewall, 'settings' | 'rules'> {
  if (webAcl?.managedByPlayground) return { settings, rules };
  return keptWebAcl ?? { settings: NO_SETTINGS, rules: [] };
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

/** The protections that are turned on in the form. */
export function protectionsOf(draft: FirewallDraft): Protection[] {
  const isOn: Record<Protection, boolean> = {
    amplifyRecommended: draft.amplifyRecommended,
    restrictDefaultDomain: draft.restrictDefaultDomain,
    ipProtection: draft.ipEnabled,
    countryProtection: draft.countryEnabled,
  };
  return (Object.keys(isOn) as Protection[]).filter((protection) => isOn[protection]);
}

function draftSettings(draft: FirewallDraft): FirewallSettings {
  return {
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

/** What a save sends, or null when nothing was changed. */
export function firewallInput(draft: FirewallDraft, opened: Firewall): FirewallInput | null {
  const { webAcl } = opened;
  const { settings, rules } = ownProtections(opened);
  const ownRules = Object.fromEntries(
    rules.flatMap(({ name, protection, fingerprint }) => (protection ? [[name, fingerprint]] : [])),
  );
  const loaded = { webAclArn: webAcl?.arn ?? null, settings, ownRules };
  if (draft.source === 'EXISTING') {
    return draft.webAclArn === loaded.webAclArn
      ? null
      : { source: 'EXISTING', webAclArn: draft.webAclArn, loaded };
  }
  if (!webAcl?.managedByPlayground) {
    return { source: 'NEW', ...draftSettings(draft), loaded };
  }
  const changes = changedFields(settings, draftSettings(draft));
  return Object.keys(changes).length > 0 ? { source: 'NEW', ...changes, loaded } : null;
}

/** The fields that a stored value of the same kind stands behind, for errorsOfChanges. */
export const FIREWALL_ERROR_SOURCES = {
  webAclArn: ['source', 'webAclArn'],
  addresses: ['source', 'ipEnabled', 'ipAction', 'addresses'],
  countryCodes: ['source', 'countryEnabled', 'countryAction', 'countryCodes'],
} as const satisfies Record<keyof FirewallErrors, readonly (keyof FirewallDraft)[]>;

/**
 * The form after a refused save: the protections that the user changed stay as typed. So does the
 * choice of the web ACL, because the typed fields are only shown with it.
 */
export function reapplyFirewall(
  opened: FirewallDraft,
  current: FirewallDraft,
  reopened: FirewallDraft,
): FirewallDraft {
  const values = reapplyFields(opened, current, reopened, [
    ['ipEnabled', 'ipAction', 'addresses'],
    ['countryEnabled', 'countryAction', 'countryCodes'],
  ]);
  return { ...values, source: current.source, webAclArn: current.webAclArn };
}

export function describeProtection(
  action: FirewallListAction | undefined,
  entries: readonly string[],
): string {
  if (!action) return 'Not enabled';
  return `Enabled - ${action === 'ALLOW' ? 'Allow' : 'Block'} ${entries.join(', ')}`;
}

export function describeIpProtection({ ipProtection }: FirewallSettings): string {
  return describeProtection(ipProtection?.action, ipProtection?.addresses ?? []);
}

export function describeCountryProtection({ countryProtection }: FirewallSettings): string {
  const countries = countryProtection?.countryCodes.map(countryName) ?? [];
  return describeProtection(countryProtection?.action, countries);
}

/** Each stored protection as text, such as "Country protection: Not enabled". */
function describeProtections({
  settings,
  rules,
}: Pick<Firewall, 'settings' | 'rules'>): Record<Protection, string> {
  const onOff = (isOn: boolean) => (isOn ? 'Enabled' : 'Not enabled');
  const change = (name: Protection) => describeChangeOf(name, rules);
  return {
    amplifyRecommended: `Amplify-recommended protection: ${onOff(settings.amplifyRecommended)}${change('amplifyRecommended')}`,
    restrictDefaultDomain: `Restrict access to amplifyapp.com: ${onOff(settings.restrictDefaultDomain)}${change('restrictDefaultDomain')}`,
    ipProtection: `IP address protection: ${describeIpProtection(settings)}${change('ipProtection')}`,
    countryProtection: `Country protection: ${describeCountryProtection(settings)}${change('countryProtection')}`,
  };
}

/** The protections that are enabled in a web ACL, for the note about a kept one. */
export function enabledProtections(webAcl: Pick<Firewall, 'settings' | 'rules'>): string[] {
  const texts = describeProtections(webAcl);
  return (Object.keys(texts) as Protection[])
    .filter((name) => webAcl.settings[name])
    .map((name) => texts[name]);
}

/** The stored settings that the next save replaces, such as "Country protection: Not enabled". */
export function replacedFirewall(draft: FirewallDraft, stored: Firewall): string[] {
  const input = firewallInput(draft, stored);
  if (!input) return [];
  const { webAcl, keptWebAcl } = stored;
  const isEditing = webAcl?.managedByPlayground === true;
  const chosenWebAcl =
    isEditing && input.source === 'NEW' ? [] : [`Web ACL: ${webAcl?.name ?? 'none'}`];
  if (input.source === 'EXISTING' || (!isEditing && !keptWebAcl)) return chosenWebAcl;
  const texts = describeProtections(ownProtections(stored));
  const protections = (Object.keys(texts) as Protection[]).filter((name) => name in input);
  return [...chosenWebAcl, ...protections.map((name) => texts[name])];
}
