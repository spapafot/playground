import { toNameKey } from '../route53/resource-names.js';

const WILDCARD_LABEL = '*.';

export interface PublicZone {
  id: string;
  name: string;
}

/** An NS record: whoever asks for a name at or below it is sent to these name servers. */
export interface Delegation {
  name: string;
  nameServers: string[];
}

export interface ZoneReader {
  /** The NS records of a zone. The one of the zone itself may be among them. */
  listDelegations: (zone: PublicZone) => Promise<Delegation[]>;
  /** The name servers that Route 53 gave to a zone. */
  listNameServers: (zone: PublicZone) => Promise<string[]>;
}

export interface ZonesOfDomain {
  /** The zones that ACM can end up at. Empty when an NS record leads out of Route 53. */
  asked: PublicZone[];
  /** The more specific zones of the domain that nobody asks. */
  unasked: PublicZone[];
}

function countLabels(name: string): number {
  return toNameKey(name).split('.').length;
}

function covers(name: string, domain: string): boolean {
  return domain === toNameKey(name) || domain.endsWith(`.${toNameKey(name)}`);
}

function withFewestLabels<Named extends { name: string }>(entries: readonly Named[]): Named[] {
  const fewest = Math.min(...entries.map(({ name }) => countLabels(name)));
  return entries.filter(({ name }) => countLabels(name) === fewest);
}

function withMostLabels<Named extends { name: string }>(entries: readonly Named[]): Named[] {
  const most = Math.max(...entries.map(({ name }) => countLabels(name)));
  return entries.filter(({ name }) => countLabels(name) === most);
}

/**
 * The public zones that ACM asks for a domain. It starts at the zone nearest the root and goes on
 * to a zone below only when an NS record has the name servers of that zone, as DNS does. Of several
 * zones with the same name it reads one, and nothing tells which, so all of them count.
 */
export async function findZonesOfDomain(
  domainName: string,
  zones: readonly PublicZone[],
  reader: ZoneReader,
): Promise<ZonesOfDomain> {
  const domain = toNameKey(domainName.replace(WILDCARD_LABEL, ''));
  const candidates = zones.filter(({ name }) => covers(name, domain));

  async function findServedZones(nameServers: readonly string[]): Promise<PublicZone[]> {
    const wanted = new Set(nameServers.map(toNameKey));
    const isServed = await Promise.all(
      candidates.map(async (zone) =>
        (await reader.listNameServers(zone)).some((server) => wanted.has(toNameKey(server))),
      ),
    );
    return withMostLabels(candidates.filter((_zone, index) => isServed[index]));
  }

  const asked = new Set<PublicZone>();
  const visited = new Set<PublicZone>();

  async function follow(zone: PublicZone): Promise<void> {
    // NS records can lead in a circle, or back to their own zone
    if (visited.has(zone)) {
      asked.add(zone);
      return;
    }
    visited.add(zone);
    const below = (await reader.listDelegations(zone)).filter(
      ({ name }) => countLabels(name) > countLabels(zone.name) && covers(name, domain),
    );
    if (below.length === 0) {
      asked.add(zone);
      return;
    }
    // A record below another one is never read: the one nearer the root comes first
    const nameServers = withFewestLabels(below).flatMap((delegation) => delegation.nameServers);
    for (const child of await findServedZones(nameServers)) await follow(child);
  }

  for (const zone of withFewestLabels(candidates)) await follow(zone);

  const deepest = Math.max(0, ...[...asked].map(({ name }) => countLabels(name)));
  return {
    asked: candidates.filter((zone) => asked.has(zone)),
    unasked: candidates.filter(({ name }) => countLabels(name) > deepest),
  };
}
