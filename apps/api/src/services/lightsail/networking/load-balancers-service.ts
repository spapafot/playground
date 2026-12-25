import {
  AttachInstancesToLoadBalancerCommand,
  AttachLoadBalancerTlsCertificateCommand,
  CreateLoadBalancerCommand,
  CreateLoadBalancerTlsCertificateCommand,
  DeleteLoadBalancerCommand,
  DeleteLoadBalancerTlsCertificateCommand,
  DetachInstancesFromLoadBalancerCommand,
  GetLoadBalancerCommand,
  GetLoadBalancersCommand,
  GetLoadBalancerTlsCertificatesCommand,
  GetLoadBalancerTlsPoliciesCommand,
  type LoadBalancer,
  type LoadBalancerAttributeName,
  type LoadBalancerTlsCertificate as SdkLoadBalancerTlsCertificate,
  type LoadBalancerTlsPolicy as SdkLoadBalancerTlsPolicy,
  UpdateLoadBalancerAttributeCommand,
} from '@aws-sdk/client-lightsail';
import { assertLoadedState } from '../../shared/loaded-state.js';
import { withReportedRollback } from '../../shared/reported-rollback.js';
import type { LightsailContext } from '../lightsail-context.js';
import {
  type LightsailLocation,
  type LightsailTag,
  toIso,
  toLocation,
  toSdkTags,
  toTags,
} from '../lightsail-mappers.js';
import { collectPages } from '../lightsail-pages.js';
import type {
  CreateLoadBalancerInput,
  CreateTlsCertificateInput,
  LoadBalancerAttributesInput,
} from './networking-schemas.js';

/** A target instance; the emulator runs no health checks, so it stays "initial". */
export interface LoadBalancerInstanceHealth {
  instanceName: string;
  /** initial, healthy, unhealthy, unused, draining or unavailable. */
  health: string;
  /** For example Lb.RegistrationInProgress. */
  reason: string | null;
}

export interface LoadBalancerCertificateReference {
  name: string;
  isAttached: boolean;
}

/** The session persistence settings, read from the load balancer's configurationOptions. */
export interface LoadBalancerConfigurationOptions {
  sessionStickinessEnabled: boolean;
  /** How long the stickiness cookie lasts; the emulator starts at 86,400 (one day). */
  cookieDurationSeconds: number | null;
}

/** A load balancer as the Networking page and the load balancer page show it. */
export interface LoadBalancerSummary {
  name: string;
  arn: string | null;
  createdAt: string | null;
  /** Region-wide: the zone is "all". */
  location: LightsailLocation;
  /** <name>-<id>.us-east-1.lb.lightsail.local in the emulator, which does not resolve. */
  dnsName: string | null;
  /** provisioning, active, active_impaired, failed or unknown. */
  state: string;
  /** HTTP, or HTTP_HTTPS once a certificate is attached. */
  protocol: string | null;
  publicPorts: number[];
  instancePort: number | null;
  healthCheckPath: string | null;
  instanceHealthSummary: LoadBalancerInstanceHealth[];
  tlsCertificateSummaries: LoadBalancerCertificateReference[];
  configurationOptions: LoadBalancerConfigurationOptions;
  httpsRedirectionEnabled: boolean;
  /** Null until a policy is chosen; the load balancer then uses the default (TLS-2016-08). */
  tlsPolicyName: string | null;
  /** dualstack, ipv4 or ipv6. */
  ipAddressType: string | null;
  tags: LightsailTag[];
}

/** A CNAME record that proves the domain; the emulator validates without one. */
export interface TlsValidationRecord {
  domainName: string | null;
  recordName: string | null;
  recordType: string | null;
  /** The emulator leaves the value out. */
  recordValue: string | null;
  /** PENDING_VALIDATION, FAILED or SUCCESS. */
  validationStatus: string | null;
}

/** A certificate of one load balancer (a separate API from the account's certificates). */
export interface LoadBalancerTlsCertificate {
  name: string;
  arn: string | null;
  createdAt: string | null;
  loadBalancerName: string | null;
  isAttached: boolean;
  /** PENDING_VALIDATION, ISSUED, INACTIVE, EXPIRED, VALIDATION_TIMED_OUT, REVOKED or FAILED. */
  status: string;
  domainName: string | null;
  subjectAlternativeNames: string[];
  domainValidationRecords: TlsValidationRecord[];
  issuedAt: string | null;
  notBefore: string | null;
  notAfter: string | null;
  issuer: string | null;
  keyAlgorithm: string | null;
  serial: string | null;
  tags: LightsailTag[];
}

export interface LoadBalancerTlsPolicy {
  name: string;
  isDefault: boolean;
  description: string | null;
  protocols: string[];
  ciphers: string[];
}

const COOKIE_DURATION_OPTION = 'SessionStickiness_LB_CookieDurationSeconds';
const STICKINESS_OPTION = 'SessionStickinessEnabled';
const TRUE_TEXT = 'true';

function toCookieDuration(value: string | undefined): number | null {
  const seconds = Number(value);
  return value !== undefined && Number.isInteger(seconds) ? seconds : null;
}

export function toLoadBalancerSummary(
  loadBalancer: LoadBalancer,
  region: string,
): LoadBalancerSummary {
  const options: Record<string, string> = loadBalancer.configurationOptions ?? {};
  return {
    name: loadBalancer.name ?? '',
    arn: loadBalancer.arn ?? null,
    createdAt: toIso(loadBalancer.createdAt),
    location: toLocation(loadBalancer.location, region),
    dnsName: loadBalancer.dnsName ?? null,
    state: loadBalancer.state ?? 'unknown',
    protocol: loadBalancer.protocol ?? null,
    publicPorts: [...(loadBalancer.publicPorts ?? [])].sort((first, second) => first - second),
    instancePort: loadBalancer.instancePort ?? null,
    healthCheckPath: loadBalancer.healthCheckPath ?? null,
    instanceHealthSummary: (loadBalancer.instanceHealthSummary ?? [])
      .filter((target) => Boolean(target.instanceName))
      .map((target) => ({
        instanceName: target.instanceName ?? '',
        health: target.instanceHealth ?? 'unknown',
        reason: target.instanceHealthReason ?? null,
      }))
      .sort((first, second) => first.instanceName.localeCompare(second.instanceName)),
    tlsCertificateSummaries: (loadBalancer.tlsCertificateSummaries ?? []).map((certificate) => ({
      name: certificate.name ?? '',
      isAttached: certificate.isAttached ?? false,
    })),
    configurationOptions: {
      sessionStickinessEnabled: options[STICKINESS_OPTION] === TRUE_TEXT,
      cookieDurationSeconds: toCookieDuration(options[COOKIE_DURATION_OPTION]),
    },
    httpsRedirectionEnabled: loadBalancer.httpsRedirectionEnabled ?? false,
    tlsPolicyName: loadBalancer.tlsPolicyName ?? null,
    ipAddressType: loadBalancer.ipAddressType ?? null,
    tags: toTags(loadBalancer.tags),
  };
}

export function toLoadBalancerTlsCertificate(
  certificate: SdkLoadBalancerTlsCertificate,
): LoadBalancerTlsCertificate {
  return {
    name: certificate.name ?? '',
    arn: certificate.arn ?? null,
    createdAt: toIso(certificate.createdAt),
    loadBalancerName: certificate.loadBalancerName ?? null,
    isAttached: certificate.isAttached ?? false,
    status: certificate.status ?? 'UNKNOWN',
    domainName: certificate.domainName ?? null,
    subjectAlternativeNames: certificate.subjectAlternativeNames ?? [],
    domainValidationRecords: (certificate.domainValidationRecords ?? []).map((record) => ({
      domainName: record.domainName ?? null,
      recordName: record.name ?? null,
      recordType: record.type ?? null,
      recordValue: record.value ?? null,
      validationStatus: record.validationStatus ?? null,
    })),
    issuedAt: toIso(certificate.issuedAt),
    notBefore: toIso(certificate.notBefore),
    notAfter: toIso(certificate.notAfter),
    issuer: certificate.issuer ?? null,
    keyAlgorithm: certificate.keyAlgorithm ?? null,
    serial: certificate.serial ?? null,
    tags: toTags(certificate.tags),
  };
}

export function toLoadBalancerTlsPolicy(policy: SdkLoadBalancerTlsPolicy): LoadBalancerTlsPolicy {
  return {
    name: policy.name ?? '',
    isDefault: policy.isDefault ?? false,
    description: policy.description ?? null,
    protocols: policy.protocols ?? [],
    ciphers: policy.ciphers ?? [],
  };
}

interface AttributeUpdate {
  attributeName: LoadBalancerAttributeName;
  attributeValue: string;
}

/** UpdateLoadBalancerAttribute takes one attribute per call, every value as text. */
export function toAttributeUpdates(attributes: LoadBalancerAttributesInput): AttributeUpdate[] {
  const updates: AttributeUpdate[] = [];
  if (attributes.healthCheckPath !== undefined) {
    updates.push({ attributeName: 'HealthCheckPath', attributeValue: attributes.healthCheckPath });
  }
  if (attributes.sessionStickinessEnabled !== undefined) {
    updates.push({
      attributeName: STICKINESS_OPTION,
      attributeValue: String(attributes.sessionStickinessEnabled),
    });
  }
  if (attributes.cookieDurationSeconds !== undefined) {
    updates.push({
      attributeName: COOKIE_DURATION_OPTION,
      attributeValue: String(attributes.cookieDurationSeconds),
    });
  }
  if (attributes.httpsRedirectionEnabled !== undefined) {
    updates.push({
      attributeName: 'HttpsRedirectionEnabled',
      attributeValue: String(attributes.httpsRedirectionEnabled),
    });
  }
  if (attributes.tlsPolicyName !== undefined) {
    updates.push({ attributeName: 'TlsPolicyName', attributeValue: attributes.tlsPolicyName });
  }
  return updates;
}

export async function listLoadBalancers(context: LightsailContext): Promise<LoadBalancerSummary[]> {
  const loadBalancers = await collectPages(async (pageToken) => {
    const output = await context.lightsail().send(new GetLoadBalancersCommand({ pageToken }));
    return { items: output.loadBalancers, nextPageToken: output.nextPageToken };
  });
  return loadBalancers.map((loadBalancer) => toLoadBalancerSummary(loadBalancer, context.region));
}

export async function getLoadBalancer(
  context: LightsailContext,
  loadBalancerName: string,
): Promise<LoadBalancerSummary> {
  const output = await context.lightsail().send(new GetLoadBalancerCommand({ loadBalancerName }));
  return toLoadBalancerSummary(output.loadBalancer ?? {}, context.region);
}

/** Created provisioning; active within a second, HTTP on port 80. */
export async function createLoadBalancer(
  context: LightsailContext,
  input: CreateLoadBalancerInput,
): Promise<LoadBalancerSummary> {
  await context.lightsail().send(
    new CreateLoadBalancerCommand({
      loadBalancerName: input.loadBalancerName,
      instancePort: input.instancePort,
      healthCheckPath: input.healthCheckPath,
      certificateName: input.certificate?.certificateName,
      certificateDomainName: input.certificate?.domainName,
      certificateAlternativeNames:
        input.certificate && input.certificate.alternativeNames.length > 0
          ? input.certificate.alternativeNames
          : undefined,
      ipAddressType: input.ipAddressType,
      tags: toSdkTags(input.tags),
    }),
  );
  return getLoadBalancer(context, input.loadBalancerName);
}

/** Refused (400) while the load balancer is a distribution's origin. */
export async function deleteLoadBalancer(
  context: LightsailContext,
  loadBalancerName: string,
): Promise<void> {
  await context.lightsail().send(new DeleteLoadBalancerCommand({ loadBalancerName }));
}

export async function attachInstances(
  context: LightsailContext,
  loadBalancerName: string,
  instanceNames: string[],
): Promise<void> {
  await context
    .lightsail()
    .send(new AttachInstancesToLoadBalancerCommand({ loadBalancerName, instanceNames }));
}

export async function detachInstances(
  context: LightsailContext,
  loadBalancerName: string,
  instanceNames: string[],
): Promise<void> {
  await context
    .lightsail()
    .send(new DetachInstancesFromLoadBalancerCommand({ loadBalancerName, instanceNames }));
}

/**
 * Applies the attributes one call at a time, in the order of toAttributeUpdates. When one is
 * refused, those before it get their previous values back. The switch of session persistence and
 * the duration of its cookie are one setting: `loaded` has to match both.
 */
export async function updateLoadBalancerAttributes(
  context: LightsailContext,
  loadBalancerName: string,
  { loaded, ...attributes }: LoadBalancerAttributesInput,
): Promise<void> {
  if (loaded) {
    const { configurationOptions } = await getLoadBalancer(context, loadBalancerName);
    assertLoadedState(`The session persistence of ${loadBalancerName}`, loaded, {
      sessionStickinessEnabled: configurationOptions.sessionStickinessEnabled,
      cookieDurationSeconds: configurationOptions.cookieDurationSeconds,
    });
  }
  const updates = toAttributeUpdates(attributes);
  const send = (update: AttributeUpdate) =>
    context
      .lightsail()
      .send(new UpdateLoadBalancerAttributeCommand({ loadBalancerName, ...update }));
  const previous =
    updates.length > 1
      ? (await context.lightsail().send(new GetLoadBalancerCommand({ loadBalancerName })))
          .loadBalancer?.configurationOptions
      : undefined;
  await withReportedRollback(
    `Check the settings of ${loadBalancerName}: part of the change was saved.`,
    async (onFailure) => {
      for (const update of updates) {
        await send(update);
        const attributeValue = previous?.[update.attributeName];
        if (attributeValue !== undefined) onFailure(() => send({ ...update, attributeValue }));
      }
    },
  );
}

export async function listTlsCertificates(
  context: LightsailContext,
  loadBalancerName: string,
): Promise<LoadBalancerTlsCertificate[]> {
  const output = await context
    .lightsail()
    .send(new GetLoadBalancerTlsCertificatesCommand({ loadBalancerName }));
  return (output.tlsCertificates ?? [])
    .map(toLoadBalancerTlsCertificate)
    .sort((first, second) => first.name.localeCompare(second.name));
}

/**
 * Requests a certificate PENDING_VALIDATION; the emulator issues it within a second. A load
 * balancer holds at most 2 certificates (400 from the emulator).
 */
export async function createTlsCertificate(
  context: LightsailContext,
  loadBalancerName: string,
  input: CreateTlsCertificateInput,
): Promise<LoadBalancerTlsCertificate> {
  await context.lightsail().send(
    new CreateLoadBalancerTlsCertificateCommand({
      loadBalancerName,
      certificateName: input.certificateName,
      certificateDomainName: input.domainName,
      certificateAlternativeNames:
        input.alternativeNames.length > 0 ? input.alternativeNames : undefined,
      tags: toSdkTags(input.tags),
    }),
  );
  const certificates = await listTlsCertificates(context, loadBalancerName);
  const created = certificates.find((certificate) => certificate.name === input.certificateName);
  return (
    created ??
    toLoadBalancerTlsCertificate({
      name: input.certificateName,
      loadBalancerName,
      domainName: input.domainName,
      status: 'PENDING_VALIDATION',
    })
  );
}

/** Only an ISSUED certificate can be attached (409 otherwise); HTTPS then opens on port 443. */
export async function attachTlsCertificate(
  context: LightsailContext,
  loadBalancerName: string,
  certificateName: string,
): Promise<void> {
  await context
    .lightsail()
    .send(new AttachLoadBalancerTlsCertificateCommand({ loadBalancerName, certificateName }));
}

/** An attached certificate needs force (409 without it). */
export async function deleteTlsCertificate(
  context: LightsailContext,
  loadBalancerName: string,
  certificateName: string,
  force: boolean,
): Promise<void> {
  await context.lightsail().send(
    new DeleteLoadBalancerTlsCertificateCommand({
      loadBalancerName,
      certificateName,
      force: force || undefined,
    }),
  );
}

export async function listTlsPolicies(context: LightsailContext): Promise<LoadBalancerTlsPolicy[]> {
  const policies = await collectPages(async (pageToken) => {
    const output = await context
      .lightsail()
      .send(new GetLoadBalancerTlsPoliciesCommand({ pageToken }));
    return { items: output.tlsPolicies, nextPageToken: output.nextPageToken };
  });
  return policies.map(toLoadBalancerTlsPolicy);
}
