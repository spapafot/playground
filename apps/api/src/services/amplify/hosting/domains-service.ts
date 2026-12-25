import {
  CreateDomainAssociationCommand,
  DeleteDomainAssociationCommand,
  GetAppCommand,
  GetDomainAssociationCommand,
  ListDomainAssociationsCommand,
  UpdateAppCommand,
  UpdateDomainAssociationCommand,
  type CustomRule,
  type DomainAssociation,
  type SubDomain,
} from '@aws-sdk/client-amplify';
import { applyListEdit, changedSinceOpenedError } from '../../shared/loaded-state.js';
import { withReportedRollback } from '../../shared/reported-rollback.js';
import type { AmplifyContext } from '../amplify-context.js';
import { listBranches } from '../amplify-service.js';
import { validationError } from './request-errors.js';

const DOMAINS_PAGE_SIZE = 50;
const REDIRECT_STATUSES = new Set(['301', '302']);
/** The status the console gives the "redirect from https://<domain> to www" rule. */
const ROOT_REDIRECT_STATUS = '302';

export interface SubDomainDto {
  /** Empty for the root domain. */
  prefix: string;
  branchName: string;
  /** https://<prefix>.<domain>, or https://<domain> for the root. */
  url: string;
  verified: boolean;
  /** For example "www CNAME <target>"; the target reads "<pending>" until it is known. */
  dnsRecord: string | null;
  /** The target of a 301 or 302 rule whose source is this URL, for "Redirects to". */
  redirectsTo: string | null;
}

export interface DomainDto {
  domainName: string;
  domainAssociationArn: string;
  /**
   * CREATING, REQUESTING_CERTIFICATE, PENDING_VERIFICATION, IN_PROGRESS, AVAILABLE,
   * PENDING_DEPLOYMENT, AWAITING_APP_CNAME, IMPORTING_CUSTOM_CERTIFICATE, UPDATING or FAILED.
   */
  domainStatus: string;
  updateStatus: string | null;
  /** Why the domain FAILED, for example the certificate request's reason. */
  statusReason: string | null;
  enableAutoSubDomain: boolean;
  subDomains: SubDomainDto[];
  /** AMPLIFY_MANAGED or CUSTOM. */
  certificateType: string | null;
  /** The CNAME record that proves the domain to the certificate authority. */
  certificateVerificationDnsRecord: string | null;
}

export interface SubDomainInput {
  prefix: string;
  branchName: string;
}

export interface CreateDomainInput {
  domainName: string;
  subDomains: SubDomainInput[];
  /** "Set up redirect from https://<domain> to https://www.<domain>". */
  redirectRootToWww?: boolean;
}

function subDomainUrl(domainName: string, prefix: string): string {
  return prefix ? `https://${prefix}.${domainName}` : `https://${domainName}`;
}

function redirectTargetFor(url: string, rules: CustomRule[]): string | null {
  const rule = rules.find(
    (candidate) =>
      REDIRECT_STATUSES.has(candidate.status ?? '') &&
      (candidate.source === url || candidate.source === `${url}/`),
  );
  return rule?.target ?? null;
}

function toSubDomainDto(
  domainName: string,
  subDomain: SubDomain,
  rules: CustomRule[],
): SubDomainDto {
  const prefix = subDomain.subDomainSetting?.prefix ?? '';
  const url = subDomainUrl(domainName, prefix);
  return {
    prefix,
    branchName: subDomain.subDomainSetting?.branchName ?? '',
    url,
    verified: subDomain.verified ?? false,
    dnsRecord: subDomain.dnsRecord ?? null,
    redirectsTo: redirectTargetFor(url, rules),
  };
}

export function toDomainDto(domain: Partial<DomainAssociation>, rules: CustomRule[]): DomainDto {
  const domainName = domain.domainName ?? '';
  return {
    domainName,
    domainAssociationArn: domain.domainAssociationArn ?? '',
    domainStatus: domain.domainStatus ?? '',
    updateStatus: domain.updateStatus ?? null,
    statusReason: domain.statusReason || null,
    enableAutoSubDomain: domain.enableAutoSubDomain ?? false,
    subDomains: (domain.subDomains ?? []).map((subDomain) =>
      toSubDomainDto(domainName, subDomain, rules),
    ),
    certificateType: domain.certificate?.type ?? null,
    certificateVerificationDnsRecord:
      domain.certificate?.certificateVerificationDNSRecord ??
      domain.certificateVerificationDNSRecord ??
      null,
  };
}

async function getCustomRules(context: AmplifyContext, appId: string): Promise<CustomRule[]> {
  const { app } = await context.amplify().send(new GetAppCommand({ appId }));
  return app?.customRules ?? [];
}

/** The emulator accepts a sub-domain for a branch that does not exist; AWS refuses it. */
async function assertBranchesExist(
  context: AmplifyContext,
  appId: string,
  subDomains: SubDomainInput[],
): Promise<void> {
  const branchNames = new Set(
    (await listBranches(context, appId)).map((branch) => branch.branchName),
  );
  const missing = subDomains.find((subDomain) => !branchNames.has(subDomain.branchName));
  if (missing) throw validationError(`The branch ${missing.branchName} does not exist.`);
}

export async function listDomains(context: AmplifyContext, appId: string): Promise<DomainDto[]> {
  const rules = await getCustomRules(context, appId);
  const domains: DomainAssociation[] = [];
  let nextToken: string | undefined;
  do {
    const page = await context
      .amplify()
      .send(new ListDomainAssociationsCommand({ appId, maxResults: DOMAINS_PAGE_SIZE, nextToken }));
    domains.push(...(page.domainAssociations ?? []));
    nextToken = page.nextToken;
  } while (nextToken);
  return domains.map((domain) => toDomainDto(domain, rules));
}

export async function getDomain(
  context: AmplifyContext,
  appId: string,
  domainName: string,
): Promise<DomainDto> {
  const rules = await getCustomRules(context, appId);
  const { domainAssociation } = await context
    .amplify()
    .send(new GetDomainAssociationCommand({ appId, domainName }));
  return toDomainDto(domainAssociation ?? {}, rules);
}

/** Answers the rules with the redirect of the root domain, which it adds when there is none. */
async function addRootRedirect(
  context: AmplifyContext,
  appId: string,
  domainName: string,
): Promise<CustomRule[]> {
  const rules = await getCustomRules(context, appId);
  const redirect = {
    source: `https://${domainName}`,
    target: `https://www.${domainName}`,
    status: ROOT_REDIRECT_STATUS,
  };
  if (rules.some((rule) => rule.source === redirect.source)) return rules;
  // Rules are evaluated in order, so the domain redirect goes before the app's own rules
  const customRules = [redirect, ...rules];
  await context.amplify().send(new UpdateAppCommand({ appId, customRules }));
  return customRules;
}

export async function createDomain(
  context: AmplifyContext,
  appId: string,
  input: CreateDomainInput,
): Promise<DomainDto> {
  await assertBranchesExist(context, appId, input.subDomains);
  const { domainAssociation } = await context.amplify().send(
    new CreateDomainAssociationCommand({
      appId,
      domainName: input.domainName,
      enableAutoSubDomain: false,
      subDomainSettings: input.subDomains,
    }),
  );
  if (!input.redirectRootToWww) {
    return toDomainDto(domainAssociation ?? {}, await getCustomRules(context, appId));
  }
  return withReportedRollback(
    `The domain ${input.domainName} stays without the redirect.`,
    async (onFailure) => {
      onFailure(() => deleteDomain(context, appId, input.domainName));
      const rules = await addRootRedirect(context, appId, input.domainName);
      return toDomainDto(domainAssociation ?? {}, rules);
    },
  );
}

export interface UpdateDomainInput {
  subDomains: SubDomainInput[];
  /** What the form was opened with: only the difference is applied. */
  loaded?: { subDomains: SubDomainInput[] };
}

/**
 * The user's change of the sub-domains on top of the current ones, which are replaced as a list.
 * A sub-domain that the user changed has to be stored as the form showed it: one that was removed
 * elsewhere must not come back.
 */
function editSubDomains(
  domainName: string,
  current: SubDomainInput[],
  { subDomains, loaded }: Required<UpdateDomainInput>,
): SubDomainInput[] {
  const [now, opened, desired] = [current, loaded.subDomains, subDomains].map((list) =>
    list.map(({ prefix, branchName }) => JSON.stringify({ prefix, branchName })),
  ) as [string[], string[], string[]];
  const parse = (entry: string) => JSON.parse(entry) as SubDomainInput;
  const hasAdded = desired.some((entry) => !opened.includes(entry));
  const prefixes = new Set(current.map(({ prefix }) => prefix));
  const isOutdated = opened.some(
    (entry) =>
      !desired.includes(entry) &&
      !now.includes(entry) &&
      (hasAdded || prefixes.has(parse(entry).prefix)),
  );
  if (isOutdated) throw changedSinceOpenedError(`A subdomain of ${domainName}`);
  const edited = applyListEdit(now, opened, desired).map(parse);
  // Two branches for one prefix: it was changed here and elsewhere
  if (new Set(edited.map(({ prefix }) => prefix)).size < edited.length) {
    throw changedSinceOpenedError(`A subdomain of ${domainName}`);
  }
  return edited;
}

/** "Manage subdomains". The emulator does not implement UpdateDomainAssociation yet (501). */
export async function updateDomain(
  context: AmplifyContext,
  appId: string,
  domainName: string,
  input: UpdateDomainInput,
): Promise<DomainDto> {
  const { loaded } = input;
  const isStored = ({ prefix, branchName }: SubDomainInput) =>
    loaded?.subDomains.some(
      (stored) => stored.prefix === prefix && stored.branchName === branchName,
    );
  await assertBranchesExist(
    context,
    appId,
    input.subDomains.filter((subDomain) => !isStored(subDomain)),
  );
  const subDomainSettings = loaded
    ? editSubDomains(domainName, (await getDomain(context, appId, domainName)).subDomains, {
        subDomains: input.subDomains,
        loaded,
      })
    : input.subDomains;
  const { domainAssociation } = await context
    .amplify()
    .send(new UpdateDomainAssociationCommand({ appId, domainName, subDomainSettings }));
  return toDomainDto(domainAssociation ?? {}, await getCustomRules(context, appId));
}

export async function deleteDomain(
  context: AmplifyContext,
  appId: string,
  domainName: string,
): Promise<void> {
  await context.amplify().send(new DeleteDomainAssociationCommand({ appId, domainName }));
}
