import Alert from '@cloudscape-design/components/alert';

import type { CertificateDomain, PublicZone } from '../acm-types';

function namesOf(zones: readonly PublicZone[]): string {
  return [...new Set(zones.map(({ name }) => name))].join(', ');
}

function describeUnaskedZones(domain: CertificateDomain): string[] {
  const { domainName, hostedZones, unaskedZones } = domain;
  if (hostedZones.length === 0) {
    return [
      `${domainName}: an NS record sends it to name servers outside of Route 53, so ACM asks none of its hosted zones (${namesOf(unaskedZones)}).`,
    ];
  }
  const asked = namesOf(hostedZones);
  return unaskedZones.map(
    ({ name }) =>
      `The records go to ${asked}, not to ${name}: ${asked} has no NS record with the name servers of ${name}.`,
  );
}

/** Names the hosted zones whose records would not help, because DNS never gets to them. */
export function UnaskedZonesAlert({ domains }: { domains: readonly CertificateDomain[] }) {
  const sentences = [
    ...new Set(
      domains.filter(({ unaskedZones }) => unaskedZones.length > 0).flatMap(describeUnaskedZones),
    ),
  ];
  return (
    <Alert type="info" header="ACM doesn't ask every hosted zone">
      {sentences.map((sentence) => (
        <div key={sentence}>{sentence}</div>
      ))}
    </Alert>
  );
}
