import {
  type CertificateStatus,
  KeyAlgorithm,
  paginateListCertificates,
} from '@aws-sdk/client-acm';
import {
  BadRequestException,
  CreateDomainNameCommand as CreateRestDomainNameCommand,
  DeleteDomainNameCommand as DeleteRestDomainNameCommand,
  GetDomainNameCommand as GetRestDomainNameCommand,
  paginateGetDomainNames,
  type PatchOperation,
  UpdateDomainNameCommand as UpdateRestDomainNameCommand,
} from '@aws-sdk/client-api-gateway';
import {
  CreateDomainNameCommand as CreateHttpDomainNameCommand,
  DeleteDomainNameCommand as DeleteHttpDomainNameCommand,
  type DomainNameConfiguration,
  GetDomainNameCommand as GetHttpDomainNameCommand,
  GetDomainNamesCommand as GetHttpDomainNamesCommand,
  GetTagsCommand as GetHttpTagsCommand,
  TagResourceCommand as TagHttpResourceCommand,
  UntagResourceCommand as UntagHttpResourceCommand,
  UpdateDomainNameCommand as UpdateHttpDomainNameCommand,
} from '@aws-sdk/client-apigatewayv2';
import { assertLoadedPolicy, assertLoadedState } from '../../shared/loaded-state.js';
import { diffTags } from '../../shared/tags.js';
import type { ApigatewayContext } from '../apigateway-context.js';
import { setRestResourceTags } from '../rest-resource-tags.js';
import type { AccessAssociationsService } from './access-associations-service.js';
import type { ApiMappingsService } from './api-mappings-service.js';
import {
  type DomainKind,
  type DomainNameDetail,
  type DomainNameSummary,
  parseDomainKey,
  toHttpDomainName,
  toRestDomainName,
} from './domain-name-mappers.js';
import { checkTruststore } from '../../shared/truststore.js';

export type SecurityPolicy = 'TLS_1_0' | 'TLS_1_2';

export interface MutualTlsInput {
  truststoreUri: string;
  truststoreVersion?: string;
}

export interface CreateDomainNameInput {
  kind: DomainKind;
  domainName: string;
  /** PRIVATE only for REST APIs, which then need a resource policy. */
  endpointType: 'REGIONAL' | 'PRIVATE';
  certificateArn: string;
  securityPolicy: SecurityPolicy;
  policy?: string;
  /** Regional domain names only; it needs an ownership verification certificate. */
  mutualTls?: MutualTlsInput;
  ownershipVerificationCertificateArn?: string;
  tags: Record<string, string>;
}

/** Only the settings that change. */
export interface UpdateDomainNameInput {
  certificateArn?: string;
  securityPolicy?: SecurityPolicy;
  /** null turns mutual TLS off. */
  mutualTls?: MutualTlsInput | null;
  ownershipVerificationCertificateArn?: string;
  /** The mutual TLS settings that the page was opened with: a truststore and its version. */
  loaded?: Pick<DomainNameSummary, 'mutualTls'>;
}

export interface CertificateOption {
  arn: string;
  domainName: string;
  status: string | null;
}

const CERTIFICATE_STATUSES: CertificateStatus[] = [
  'ISSUED',
  'PENDING_VALIDATION',
  'FAILED',
  'INACTIVE',
  'EXPIRED',
  'VALIDATION_TIMED_OUT',
  'REVOKED',
];

/** Only the settings that changed; private domains keep their certificate in another field. */
export function restDomainPatches(
  current: DomainNameSummary,
  input: UpdateDomainNameInput,
): PatchOperation[] {
  const patches: PatchOperation[] = [];
  if (input.certificateArn !== undefined && input.certificateArn !== current.certificateArn) {
    const path = current.endpointType === 'PRIVATE' ? '/certificateArn' : '/regionalCertificateArn';
    patches.push({ op: 'replace', path, value: input.certificateArn });
  }
  if (input.securityPolicy !== undefined && input.securityPolicy !== current.securityPolicy) {
    patches.push({ op: 'replace', path: '/securityPolicy', value: input.securityPolicy });
  }
  if (input.mutualTls !== undefined) {
    patches.push(...restMutualTlsPatches(current, input.mutualTls));
  }
  const ownershipArn = input.ownershipVerificationCertificateArn;
  if (ownershipArn && ownershipArn !== current.ownershipVerificationCertificateArn) {
    patches.push({
      op: 'replace',
      path: '/ownershipVerificationCertificateArn',
      value: ownershipArn,
    });
  }
  return patches;
}

function restMutualTlsPatches(
  current: DomainNameSummary,
  mutualTls: MutualTlsInput | null,
): PatchOperation[] {
  // An empty truststore URI turns mutual TLS off
  if (!mutualTls) {
    return current.mutualTls
      ? [{ op: 'replace', path: '/mutualTlsAuthentication/truststoreUri', value: '' }]
      : [];
  }
  const patches: PatchOperation[] = [];
  if (mutualTls.truststoreUri !== current.mutualTls?.truststoreUri) {
    patches.push({
      op: 'replace',
      path: '/mutualTlsAuthentication/truststoreUri',
      value: mutualTls.truststoreUri,
    });
  }
  const truststoreVersion = mutualTls.truststoreVersion ?? null;
  if (truststoreVersion !== (current.mutualTls?.truststoreVersion ?? null)) {
    patches.push({
      op: 'replace',
      path: '/mutualTlsAuthentication/truststoreVersion',
      value: truststoreVersion ?? '',
    });
  }
  return patches;
}

/** An empty truststore URI turns mutual TLS off; undefined leaves it as it is. */
function httpMutualTlsUpdate(
  mutualTls: MutualTlsInput | null | undefined,
): { TruststoreUri: string; TruststoreVersion?: string } | undefined {
  if (mutualTls === undefined) return undefined;
  if (mutualTls === null) return { TruststoreUri: '' };
  return {
    TruststoreUri: mutualTls.truststoreUri,
    TruststoreVersion: mutualTls.truststoreVersion,
  };
}

/**
 * UpdateDomainName replaces the whole configuration: without the IP address type or the ownership
 * certificate, which has to be there while mutual TLS is on, both would be gone.
 */
function httpConfigurationUpdate(
  current: DomainNameConfiguration | undefined,
  input: UpdateDomainNameInput,
): DomainNameConfiguration {
  return {
    ...current,
    // API Gateway sets these
    ApiGatewayDomainName: undefined,
    CertificateUploadDate: undefined,
    DomainNameStatus: undefined,
    DomainNameStatusMessage: undefined,
    HostedZoneId: undefined,
    CertificateArn: input.certificateArn ?? current?.CertificateArn,
    SecurityPolicy: input.securityPolicy ?? current?.SecurityPolicy,
    OwnershipVerificationCertificateArn:
      input.ownershipVerificationCertificateArn ?? current?.OwnershipVerificationCertificateArn,
  };
}

/** A version belongs to its truststore, so both are only replaced as the page showed them. */
function assertMutualTls(input: UpdateDomainNameInput, current: DomainNameSummary): void {
  if (input.mutualTls === undefined || !input.loaded) return;
  assertLoadedState(
    `The mutual TLS settings of ${current.domainName}`,
    input.loaded.mutualTls,
    current.mutualTls,
  );
}

export function createDomainNamesService(
  context: ApigatewayContext,
  mappings: ApiMappingsService,
  accessAssociations: AccessAssociationsService,
) {
  async function listHttpDomainNames(): Promise<DomainNameSummary[]> {
    const domains: DomainNameSummary[] = [];
    let nextToken: string | undefined;
    do {
      const page = await context
        .http()
        .send(new GetHttpDomainNamesCommand({ NextToken: nextToken }));
      domains.push(...(page.Items ?? []).map(toHttpDomainName));
      nextToken = page.NextToken;
    } while (nextToken);
    return domains;
  }

  async function listRestDomainNames(): Promise<DomainNameSummary[]> {
    const domains: DomainNameSummary[] = [];
    for await (const page of paginateGetDomainNames({ client: context.rest() }, {})) {
      domains.push(...(page.items ?? []).map(toRestDomainName));
    }
    return domains;
  }

  async function listDomainNames(): Promise<DomainNameSummary[]> {
    const [httpDomains, restDomains] = await Promise.all([
      listHttpDomainNames(),
      listRestDomainNames(),
    ]);
    return [...httpDomains, ...restDomains].sort((left, right) =>
      left.domainName.localeCompare(right.domainName),
    );
  }

  async function getSummary(kind: DomainKind, key: string): Promise<DomainNameSummary> {
    const { domainName, domainNameId } = parseDomainKey(key);
    if (kind === 'http') {
      return toHttpDomainName(
        await context.http().send(new GetHttpDomainNameCommand({ DomainName: domainName })),
      );
    }
    return toRestDomainName(
      await context.rest().send(new GetRestDomainNameCommand({ domainName, domainNameId })),
    );
  }

  async function getDomainName(kind: DomainKind, key: string): Promise<DomainNameDetail> {
    const { domainName, domainNameId } = parseDomainKey(key);
    if (kind === 'http') {
      const domain = await context
        .http()
        .send(new GetHttpDomainNameCommand({ DomainName: domainName }));
      return {
        ...toHttpDomainName(domain),
        policy: null,
        tags: domain.Tags ?? {},
        mappings: await mappings.listMappings(kind, key),
      };
    }
    const domain = await context
      .rest()
      .send(new GetRestDomainNameCommand({ domainName, domainNameId }));
    return {
      ...toRestDomainName(domain),
      policy: domain.policy ?? null,
      tags: domain.tags ?? {},
      mappings: await mappings.listMappings(kind, key),
    };
  }

  /** Before API Gateway reads it: one bad certificate stops the emulator. */
  async function checkMutualTls(mutualTls: MutualTlsInput | null | undefined): Promise<void> {
    if (!mutualTls) return;
    await checkTruststore(context.s3(), mutualTls.truststoreUri, mutualTls.truststoreVersion);
  }

  async function createDomainName(input: CreateDomainNameInput): Promise<DomainNameSummary> {
    await checkMutualTls(input.mutualTls);
    const tags = Object.keys(input.tags).length > 0 ? input.tags : undefined;
    if (input.kind === 'http') {
      return toHttpDomainName(
        await context.http().send(
          new CreateHttpDomainNameCommand({
            DomainName: input.domainName,
            DomainNameConfigurations: [
              {
                CertificateArn: input.certificateArn,
                EndpointType: 'REGIONAL',
                SecurityPolicy: input.securityPolicy,
                OwnershipVerificationCertificateArn: input.mutualTls
                  ? input.ownershipVerificationCertificateArn
                  : undefined,
              },
            ],
            MutualTlsAuthentication: input.mutualTls && {
              TruststoreUri: input.mutualTls.truststoreUri,
              TruststoreVersion: input.mutualTls.truststoreVersion,
            },
            Tags: tags,
          }),
        ),
      );
    }
    const isPrivate = input.endpointType === 'PRIVATE';
    return toRestDomainName(
      await context.rest().send(
        new CreateRestDomainNameCommand({
          domainName: input.domainName,
          // Private domain names take the certificate in the edge field, as API Gateway does
          certificateArn: isPrivate ? input.certificateArn : undefined,
          regionalCertificateArn: isPrivate ? undefined : input.certificateArn,
          endpointConfiguration: { types: [input.endpointType] },
          securityPolicy: input.securityPolicy,
          policy: isPrivate ? input.policy : undefined,
          mutualTlsAuthentication: input.mutualTls,
          ownershipVerificationCertificateArn: input.mutualTls
            ? input.ownershipVerificationCertificateArn
            : undefined,
          tags,
        }),
      ),
    );
  }

  async function updateDomainName(
    kind: DomainKind,
    key: string,
    input: UpdateDomainNameInput,
  ): Promise<DomainNameDetail> {
    await checkMutualTls(input.mutualTls);
    const { domainName, domainNameId } = parseDomainKey(key);
    if (kind === 'http') {
      if (Object.values(input).every((value) => value === undefined)) {
        return getDomainName(kind, key);
      }
      const current = await context
        .http()
        .send(new GetHttpDomainNameCommand({ DomainName: domainName }));
      assertMutualTls(input, toHttpDomainName(current));
      await context.http().send(
        new UpdateHttpDomainNameCommand({
          DomainName: domainName,
          DomainNameConfigurations: [
            httpConfigurationUpdate(current.DomainNameConfigurations?.[0], input),
          ],
          MutualTlsAuthentication: httpMutualTlsUpdate(input.mutualTls),
        }),
      );
      return getDomainName(kind, key);
    }
    const current = await getSummary(kind, key);
    assertMutualTls(input, current);
    const patchOperations = restDomainPatches(current, input);
    if (patchOperations.length > 0) {
      await context
        .rest()
        .send(new UpdateRestDomainNameCommand({ domainName, domainNameId, patchOperations }));
    }
    return getDomainName(kind, key);
  }

  async function deleteDomainName(kind: DomainKind, key: string): Promise<void> {
    const { domainName, domainNameId } = parseDomainKey(key);
    if (kind === 'http') {
      await context.http().send(new DeleteHttpDomainNameCommand({ DomainName: domainName }));
      return;
    }
    if (domainNameId) {
      // The emulator keeps listing the access associations of a deleted private domain name,
      // so they are deleted first
      const associations = await accessAssociations.listAccessAssociations();
      for (const association of associations.filter((entry) => entry.domainKey === key)) {
        await accessAssociations.deleteAccessAssociation(association.arn);
      }
    }
    await context.rest().send(new DeleteRestDomainNameCommand({ domainName, domainNameId }));
  }

  /**
   * Only private REST domain names have a resource policy. `loaded` is the policy that the page was
   * opened with.
   */
  async function setPolicy(
    key: string,
    policy: string,
    loaded?: string | null,
  ): Promise<DomainNameDetail> {
    const { domainName, domainNameId } = parseDomainKey(key);
    if (!domainNameId) {
      throw new BadRequestException({
        message: 'Only private domain names have a resource policy.',
        $metadata: { httpStatusCode: 400 },
      });
    }
    if (loaded !== undefined) {
      const current = await context
        .rest()
        .send(new GetRestDomainNameCommand({ domainName, domainNameId }));
      assertLoadedPolicy(`The resource policy of ${domainName}`, loaded, current.policy ?? null);
    }
    await context.rest().send(
      new UpdateRestDomainNameCommand({
        domainName,
        domainNameId,
        patchOperations: [{ op: 'replace', path: '/policy', value: policy }],
      }),
    );
    return getDomainName('rest', key);
  }

  async function setTags(
    kind: DomainKind,
    key: string,
    tags: Record<string, string>,
    loaded?: Record<string, string>,
  ): Promise<void> {
    const { arn } = await getSummary(kind, key);
    if (!arn) return;
    if (kind === 'rest') {
      await setRestResourceTags(context.rest(), arn, tags, loaded);
      return;
    }
    const current = (await context.http().send(new GetHttpTagsCommand({ ResourceArn: arn }))).Tags;
    const { removedKeys, changedTags } = diffTags(current ?? {}, tags, loaded);
    // A refused tag stops the save before any other tag is gone
    if (Object.keys(changedTags).length > 0) {
      await context
        .http()
        .send(new TagHttpResourceCommand({ ResourceArn: arn, Tags: changedTags }));
    }
    if (removedKeys.length > 0) {
      await context
        .http()
        .send(new UntagHttpResourceCommand({ ResourceArn: arn, TagKeys: removedKeys }));
    }
  }

  /** The ACM certificates a domain can use; REST APIs need an issued one. */
  async function listCertificates(): Promise<CertificateOption[]> {
    const certificates: CertificateOption[] = [];
    const pages = paginateListCertificates(
      { client: context.acm() },
      {
        CertificateStatuses: CERTIFICATE_STATUSES,
        // Without this filter ACM lists only RSA keys of 1024 and 2048 bits
        Includes: { keyTypes: Object.values(KeyAlgorithm) },
      },
    );
    for await (const page of pages) {
      for (const certificate of page.CertificateSummaryList ?? []) {
        certificates.push({
          arn: certificate.CertificateArn ?? '',
          domainName: certificate.DomainName ?? '',
          status: certificate.Status ?? null,
        });
      }
    }
    return certificates.sort((left, right) => left.domainName.localeCompare(right.domainName));
  }

  return {
    listDomainNames,
    getDomainName,
    createDomainName,
    updateDomainName,
    deleteDomainName,
    setPolicy,
    setTags,
    listCertificates,
  };
}

export type DomainNamesService = ReturnType<typeof createDomainNamesService>;
