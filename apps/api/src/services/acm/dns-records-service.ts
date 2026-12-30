import {
  type Change,
  ChangeResourceRecordSetsCommand,
  paginateListHostedZones,
  type Route53Client,
  type RRType,
} from '@aws-sdk/client-route-53';
import { toHostedZoneId, toNameKey, toReadableName } from '../route53/resource-names.js';
import { refusal, withReason } from '../route53/route53-errors.js';
import { afterFinalStep } from '../shared/reported-rollback.js';
import type { CertificateDetailDto, ValidationRecordDto } from './acm-service.js';

/** The lifetime that the console gives to a validation record. */
const RECORD_TTL_SECONDS = 300;
const WILDCARD_LABEL = '*.';

export interface PublicZone {
  id: string;
  name: string;
}

export interface CertificateDomainDto {
  domainName: string;
  /** The public hosted zones that answer for the domain; empty when Route 53 has none. */
  hostedZones: PublicZone[];
}

/**
 * The public zones that answer for a domain: those with the longest name that it ends with. ACM
 * asks the most specific zone only. Of several zones with the same name it reads one, and nothing
 * tells which, so all of them count.
 */
export function zonesOfDomain(domainName: string, zones: readonly PublicZone[]): PublicZone[] {
  const domain = toNameKey(domainName.replace(WILDCARD_LABEL, ''));
  const matches = zones.filter((zone) => {
    const zoneName = toNameKey(zone.name);
    return domain === zoneName || domain.endsWith(`.${zoneName}`);
  });
  const longest = Math.max(...matches.map((zone) => toNameKey(zone.name).length));
  return matches.filter((zone) => toNameKey(zone.name).length === longest);
}

function toChange(record: ValidationRecordDto): Change {
  return {
    // A record that is there already, from an earlier try or another certificate, is no error
    Action: 'UPSERT',
    ResourceRecordSet: {
      Name: record.name,
      Type: record.type as RRType,
      TTL: RECORD_TTL_SECONDS,
      ResourceRecords: [{ Value: record.value }],
    },
  };
}

export function createDnsRecordsService(
  getClient: () => Route53Client,
  getCertificate: (certificateId: string) => Promise<CertificateDetailDto>,
) {
  async function listPublicZones(): Promise<PublicZone[]> {
    const zones: PublicZone[] = [];
    for await (const page of paginateListHostedZones({ client: getClient() }, {})) {
      for (const zone of page.HostedZones ?? []) {
        if (zone.Config?.PrivateZone) continue;
        zones.push({ id: toHostedZoneId(zone.Id), name: toReadableName(zone.Name ?? '') });
      }
    }
    return zones;
  }

  async function listDomains(certificateId: string): Promise<CertificateDomainDto[]> {
    const [{ domainValidations }, zones] = await Promise.all([
      getCertificate(certificateId),
      listPublicZones(),
    ]);
    return domainValidations.map(({ domainName }) => ({
      domainName,
      hostedZones: zonesOfDomain(domainName, zones),
    }));
  }

  /** Writes the validation records of these domains and answers the zones that have them now. */
  async function createRecords(
    certificateId: string,
    domainNames: readonly string[],
  ): Promise<PublicZone[]> {
    const [{ domainValidations }, zones] = await Promise.all([
      getCertificate(certificateId),
      listPublicZones(),
    ]);
    const changes = new Map<PublicZone, Map<string, Change>>();
    for (const domainName of domainNames) {
      const record = domainValidations.find((entry) => entry.domainName === domainName)?.record;
      if (!record) throw refusal(`The certificate has no validation record for ${domainName}.`);
      const zonesOfRecord = zonesOfDomain(domainName, zones);
      if (zonesOfRecord.length === 0) {
        throw refusal(`Route 53 has no public hosted zone for ${domainName}.`);
      }
      for (const zone of zonesOfRecord) {
        // A name and its wildcard share one record, which Route 53 takes once per batch
        const changesOfZone = changes.get(zone) ?? new Map<string, Change>();
        changes.set(zone, changesOfZone.set(record.name, toChange(record)));
      }
    }

    const finished: PublicZone[] = [];
    for (const [zone, changesOfZone] of changes) {
      const change = () =>
        withReason(
          getClient().send(
            new ChangeResourceRecordSetsCommand({
              HostedZoneId: zone.id,
              ChangeBatch: { Changes: [...changesOfZone.values()] },
            }),
          ),
        );
      const failureText = `The records in the hosted zone ${zone.name} (${zone.id}) were not created.`;
      const doneText =
        finished.length > 0
          ? `The records in ${finished.map(({ name }) => name).join(', ')} were created. ${failureText}`
          : failureText;
      await afterFinalStep(doneText, change);
      finished.push(zone);
    }
    return finished;
  }

  return { listDomains, createRecords };
}

export type DnsRecordsService = ReturnType<typeof createDnsRecordsService>;
