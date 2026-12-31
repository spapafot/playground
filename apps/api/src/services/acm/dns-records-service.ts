import {
  type Change,
  ChangeResourceRecordSetsCommand,
  GetHostedZoneCommand,
  paginateListHostedZones,
  type Route53Client,
  type RRType,
} from '@aws-sdk/client-route-53';
import type { RecordsService } from '../route53/records/records-service.js';
import { toHostedZoneId, toReadableName } from '../route53/resource-names.js';
import { refusal, withReason } from '../route53/route53-errors.js';
import { afterFinalStep } from '../shared/reported-rollback.js';
import type { CertificateDetailDto, ValidationRecordDto } from './acm-service.js';
import {
  findZonesOfDomain,
  type PublicZone,
  type ZoneReader,
  type ZonesOfDomain,
} from './zones-of-domain.js';

/** The lifetime that the console gives to a validation record. */
const RECORD_TTL_SECONDS = 300;

export interface CertificateDomainDto {
  domainName: string;
  /** The public hosted zones that ACM asks for the domain; empty when it asks none. */
  hostedZones: PublicZone[];
  /** Its more specific public hosted zones, to which no NS record leads. */
  unaskedZones: PublicZone[];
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

/** Reads each zone on its first use and keeps what it got for the next domain. */
function oncePerZone<Result>(read: (zone: PublicZone) => Promise<Result>) {
  const readings = new Map<string, Promise<Result>>();
  return (zone: PublicZone): Promise<Result> => {
    const reading = readings.get(zone.id) ?? read(zone);
    readings.set(zone.id, reading);
    return reading;
  };
}

export function createDnsRecordsService(
  getClient: () => Route53Client,
  getCertificate: (certificateId: string) => Promise<CertificateDetailDto>,
  listRecords: RecordsService['listRecords'],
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

  async function createZoneFinder(): Promise<(domainName: string) => Promise<ZonesOfDomain>> {
    const zones = await listPublicZones();
    const reader: ZoneReader = {
      listDelegations: oncePerZone(async ({ id }) =>
        (await listRecords(id))
          .filter(({ type }) => type === 'NS')
          .map(({ name, values }) => ({ name, nameServers: values })),
      ),
      listNameServers: oncePerZone(async ({ id }) => {
        const zone = await getClient().send(new GetHostedZoneCommand({ Id: id }));
        return zone.DelegationSet?.NameServers ?? [];
      }),
    };
    return (domainName) => findZonesOfDomain(domainName, zones, reader);
  }

  async function listDomains(certificateId: string): Promise<CertificateDomainDto[]> {
    const [{ domainValidations }, findZones] = await Promise.all([
      getCertificate(certificateId),
      createZoneFinder(),
    ]);
    const domains: CertificateDomainDto[] = [];
    for (const { domainName } of domainValidations) {
      const { asked, unasked } = await findZones(domainName);
      domains.push({ domainName, hostedZones: asked, unaskedZones: unasked });
    }
    return domains;
  }

  /** Writes the validation records of these domains and answers the zones that have them now. */
  async function createRecords(
    certificateId: string,
    domainNames: readonly string[],
  ): Promise<PublicZone[]> {
    const [{ domainValidations }, findZones] = await Promise.all([
      getCertificate(certificateId),
      createZoneFinder(),
    ]);
    const changes = new Map<PublicZone, Map<string, Change>>();
    for (const domainName of domainNames) {
      const record = domainValidations.find((entry) => entry.domainName === domainName)?.record;
      if (!record) throw refusal(`The certificate has no validation record for ${domainName}.`);
      const { asked, unasked } = await findZones(domainName);
      if (asked.length === 0) {
        throw refusal(
          unasked.length === 0
            ? `Route 53 has no public hosted zone for ${domainName}.`
            : `An NS record sends ${domainName} to name servers outside of Route 53, so ACM would not find the record.`,
        );
      }
      for (const zone of asked) {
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
