import { reapplyEntries } from '../../../utils/edited-form';
import type { CustomDomain, SubDomainInput } from './hosting-types';

/** The API's domain name rule (apps/api/src/services/amplify/hosting/route-params.ts). */
const DOMAIN_NAME_PATTERN =
  /^(((?!-)[A-Za-z0-9-]{0,62}[A-Za-z0-9])\.)+((?!-)[A-Za-z0-9-]{1,62}[A-Za-z0-9])(\.)?$/;
const SUB_DOMAIN_PREFIX_PATTERN =
  /^$|^(?!-)[A-Za-z0-9-]{0,62}[A-Za-z0-9](\.(?!-)[A-Za-z0-9-]{0,62}[A-Za-z0-9])*$/;
const MAX_DOMAIN_LENGTH = 253;

/** Playground has no Route 53 module, so "Amazon Route53" is plain text here. */
export const DOMAINS_DESCRIPTION =
  'Use your own custom domain with free HTTPS to provide a secure, friendly URL for your app. ' +
  'Register your domain on Amazon Route53 for a one-click setup, or connect any domain ' +
  'registered on a 3rd party provider.';

const STATUS_WORDS: Readonly<Record<string, string>> = { CNAME: 'CNAME' };

export type DomainStatusTone = 'success' | 'error' | 'pending';

/** "PENDING_VERIFICATION" reads "Pending verification", as the console words statuses. */
export function domainStatusLabel(status: string): string {
  const words = status.split('_').map((word, index) => {
    const known = STATUS_WORDS[word];
    if (known) {
      return known;
    }
    const lower = word.toLowerCase();
    return index === 0 ? lower.charAt(0).toUpperCase() + lower.slice(1) : lower;
  });
  return words.join(' ');
}

export function domainStatusTone(status: string): DomainStatusTone {
  if (status === 'AVAILABLE') {
    return 'success';
  }
  return status === 'FAILED' ? 'error' : 'pending';
}

export function domainNameError(domainName: string): string | undefined {
  if (domainName === '') {
    return 'Required';
  }
  if (domainName.length > MAX_DOMAIN_LENGTH || !DOMAIN_NAME_PATTERN.test(domainName)) {
    return 'Enter a root domain such as example.com.';
  }
  return undefined;
}

export interface SubDomainDraft {
  key: number;
  prefix: string;
  branchName: string;
}

/** Errors by row key: an invalid or repeated subdomain. */
export function subDomainErrors(rows: readonly SubDomainDraft[]): Map<number, string> {
  const errors = new Map<number, string>();
  const seen = new Set<string>();
  for (const row of rows) {
    const prefix = row.prefix.trim().toLowerCase();
    if (!SUB_DOMAIN_PREFIX_PATTERN.test(prefix)) {
      errors.set(row.key, 'Enter a subdomain such as www, or leave it empty for the root.');
    } else if (seen.has(prefix)) {
      errors.set(row.key, 'Each subdomain can appear once.');
    }
    seen.add(prefix);
  }
  return errors;
}

/** The rows of a domain's subdomains; none when the domain is gone. */
export function subDomainDrafts(domain: CustomDomain | undefined): SubDomainDraft[] {
  return (domain?.subDomains ?? []).map(({ prefix, branchName }, key) => ({
    key,
    prefix,
    branchName,
  }));
}

/** The rows after a refused save: those that the user changed stay, the others are the new ones. */
export function reapplySubDomains(
  opened: readonly SubDomainDraft[],
  current: readonly SubDomainDraft[],
  reopened: readonly SubDomainDraft[],
): SubDomainDraft[] {
  const [before, now, after] = [opened, current, reopened].map(subDomainInputs) as [
    SubDomainInput[],
    SubDomainInput[],
    SubDomainInput[],
  ];
  return reapplyEntries(before, now, after, (row) => row.prefix).map((row, key) => ({
    key,
    ...row,
  }));
}

function subDomainText({ prefix, branchName }: SubDomainInput): string {
  return `${prefix || 'the root domain'} (${branchName})`;
}

/** What the next save does to the stored subdomains, such as "replaces www (main)". */
export function describeSubDomainSave(
  rows: readonly SubDomainDraft[],
  stored: readonly SubDomainInput[],
): string {
  const wanted = subDomainInputs(rows);
  const isIn = (list: readonly SubDomainInput[], entry: SubDomainInput) =>
    list.some((other) => subDomainText(other) === subDomainText(entry));
  const replaced = stored.filter((entry) => !isIn(wanted, entry)).map(subDomainText);
  const added = wanted
    .filter((entry) => !stored.some(({ prefix }) => prefix === entry.prefix))
    .map(subDomainText);
  return [
    replaced.length > 0 && `replaces ${replaced.join(', ')}`,
    added.length > 0 && `adds ${added.join(', ')}`,
  ]
    .filter(Boolean)
    .join(' and ');
}

export function subDomainInputs(rows: readonly SubDomainDraft[]): SubDomainInput[] {
  return rows.map((row) => ({ prefix: row.prefix.trim(), branchName: row.branchName }));
}

export function hasDomain(domains: readonly CustomDomain[], domainName: string): boolean {
  const wanted = domainName.toLowerCase().replace(/\.$/, '');
  return domains.some((domain) => domain.domainName.toLowerCase() === wanted);
}
