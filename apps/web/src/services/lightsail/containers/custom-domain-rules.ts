import { certificateDomainNames } from '../lightsail-format';
import type { CertificateSummary } from '../lightsail-types';
import type { ContainerServiceDomains, DomainAssignment } from './containers-types';

/** Lightsail's limit for one container service. */
export const MAX_CUSTOM_DOMAINS = 4;

const WILDCARD_PREFIX = '*.';
const DOMAIN_NAME_PATTERN = /^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/;

/** The custom domains of a service, one entry per domain. */
export function domainAssignments(
  publicDomainNames: readonly ContainerServiceDomains[],
): DomainAssignment[] {
  return publicDomainNames.flatMap(({ certificateName, domainNames }) =>
    domainNames.map((domainName) => ({ certificateName, domainName })),
  );
}

/** A wildcard name stands for one label: *.example.com covers a.example.com, not a.b.example.com. */
function isCoveredBy(domainName: string, certificateName: string): boolean {
  if (!certificateName.startsWith(WILDCARD_PREFIX)) return domainName === certificateName;
  const parentDomain = domainName.slice(domainName.indexOf('.') + 1);
  return parentDomain === certificateName.slice(WILDCARD_PREFIX.length);
}

/** The names of a certificate that can be entered as they are, which leaves out wildcards. */
export function assignableNames(certificate: CertificateSummary | undefined): string[] {
  if (!certificate) return [];
  return certificateDomainNames(certificate).filter((name) => !name.startsWith(WILDCARD_PREFIX));
}

interface DomainContext {
  certificate: CertificateSummary | undefined;
  services: readonly { name: string; publicDomainNames: readonly ContainerServiceDomains[] }[];
}

/** Why a domain (trimmed, lower-case) can't be added, or null. The emulator checks none of this. */
export function customDomainError(
  domainName: string,
  { certificate, services }: DomainContext,
): string | null {
  if (!domainName) return 'Enter a domain name.';
  if (!DOMAIN_NAME_PATTERN.test(domainName)) return 'Enter a domain name such as www.example.com.';
  if (certificate) {
    const covered = certificateDomainNames(certificate).map((name) => name.toLowerCase());
    if (!covered.some((name) => isCoveredBy(domainName, name))) {
      return `The certificate ${certificate.name} is not valid for this domain, so browsers would show a warning. It covers ${covered.join(', ')}.`;
    }
  }
  const owner = services.find(({ publicDomainNames }) =>
    domainAssignments(publicDomainNames).some(
      (assignment) => assignment.domainName.toLowerCase() === domainName,
    ),
  );
  return owner ? `The container service ${owner.name} already has this domain.` : null;
}
