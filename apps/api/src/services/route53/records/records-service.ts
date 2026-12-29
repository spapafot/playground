import {
  type Change,
  ChangeResourceRecordSetsCommand,
  CreateResourceRecordSetProtectionsCommand,
  type GeoLocationDetails,
  ListGeoLocationsCommand,
  ListResourceRecordSetsCommand,
  type ResourceRecordSet,
  type Route53Client,
  type RRType,
  TestDNSAnswerCommand,
} from '@aws-sdk/client-route-53';
import { isDeepStrictEqual } from 'node:util';
import { changedSinceOpenedError } from '../../shared/loaded-state.js';
import { mergeEdit } from '../../shared/merge-edit.js';
import { withReportedRollback } from '../../shared/reported-rollback.js';
import { assertExactFields } from '../exact-fields.js';
import { toReadableName } from '../resource-names.js';
import { withReason } from '../route53-errors.js';
import {
  applyRecordEdit,
  describeRecord,
  toRecord,
  toRecordKey,
  toResourceRecordSet,
} from './record-mappers.js';
import type { RecordDto, RecordInput } from './record-types.js';

export interface NewRecord extends RecordInput {
  /** Protects the name and type of the record as soon as it is there. */
  isProtected: boolean;
}

export interface RecordEdit {
  /** The record that the form was opened with. */
  loaded: RecordDto;
  record: RecordInput;
  /** The other weighted records of its name and type that a new TTL goes to, as the form had them. */
  loadedGroup?: RecordDto[];
}

export interface TestQuery {
  recordName: string;
  recordType: RRType;
  resolverIp?: string;
  clientSubnetIp?: string;
  clientSubnetMask?: string;
}

export interface TestAnswerDto {
  recordName: string;
  recordType: string;
  responseCode: string;
  protocol: string;
  nameserver: string;
  values: string[];
}

export interface GeoLocationDto {
  continentCode: string | null;
  countryCode: string | null;
  subdivisionCode: string | null;
  name: string;
}

function toGeoLocation(location: GeoLocationDetails): GeoLocationDto {
  const { ContinentName, CountryName, SubdivisionName } = location;
  return {
    continentCode: location.ContinentCode ?? null,
    countryCode: location.CountryCode ?? null,
    subdivisionCode: location.SubdivisionCode ?? null,
    name: ContinentName ?? [CountryName, SubdivisionName].filter(Boolean).join(' - '),
  };
}

/** The fields of an edit without those that only the zone's list has. */
function toInput({ trafficPolicyInstanceId, ...record }: RecordDto): RecordInput {
  void trafficPolicyInstanceId;
  return record;
}

/** A form that turns an alias into a plain record, or the other way, replaces all of its target. */
function targetUnits(edited: RecordInput, loaded: RecordInput) {
  const isSwitched = (edited.alias === null) !== (loaded.alias === null);
  return [
    ...(isSwitched
      ? ([['alias', 'values', 'ttl']] as const)
      : (['alias', 'values', 'ttl'] as const)),
    'routing',
    'healthCheckId',
  ] as const;
}

/**
 * The changes that give a new TTL to the other weighted records of the same name and type. Route 53
 * wants one TTL for all of them. AWS changes the others itself, and the emulator refuses a change
 * of only one. Refused when the group is no longer the one that the user saw.
 */
function changesOfGroupTtl(
  recordSets: readonly ResourceRecordSet[],
  stored: ResourceRecordSet,
  edited: ResourceRecordSet,
  loadedGroup: readonly RecordDto[],
): Change[] {
  const groupOf = (set: ResourceRecordSet) =>
    toRecordKey({ ...toRecord(set), setIdentifier: null });
  const isGroupChange =
    stored.Weight !== undefined &&
    edited.Weight !== undefined &&
    stored.TTL !== undefined &&
    edited.TTL !== undefined &&
    stored.TTL !== edited.TTL &&
    groupOf(stored) === groupOf(edited);
  if (!isGroupChange) return [];
  const others = recordSets.filter(
    (set) => set !== stored && set.TTL !== undefined && groupOf(set) === groupOf(stored),
  );
  const loadedByKey = new Map(loadedGroup.map((record) => [toRecordKey(record), record]));
  const isGroupUnchanged =
    others.length === loadedByKey.size &&
    others.map(toRecord).every((record) => {
      return isDeepStrictEqual(record, loadedByKey.get(toRecordKey(record)));
    });
  if (!isGroupUnchanged) {
    const { name } = toRecord(stored);
    throw changedSinceOpenedError(`The group of weighted records of ${name}`);
  }
  return others.map((set) => ({
    Action: 'UPSERT',
    ResourceRecordSet: { ...set, TTL: edited.TTL },
  }));
}

export function createRecordsService(getClient: () => Route53Client) {
  /** The record sets as Route 53 has them, which a change of one needs. */
  async function readRecordSets(hostedZoneId: string): Promise<ResourceRecordSet[]> {
    const recordSets: ResourceRecordSet[] = [];
    let start: Partial<
      Record<'StartRecordName' | 'StartRecordIdentifier', string> & { StartRecordType: RRType }
    > = {};
    for (;;) {
      const page = await getClient().send(
        new ListResourceRecordSetsCommand({ HostedZoneId: hostedZoneId, ...start }),
      );
      recordSets.push(...(page.ResourceRecordSets ?? []));
      if (!page.IsTruncated || !page.NextRecordName) return recordSets;
      start = {
        StartRecordName: page.NextRecordName,
        StartRecordType: page.NextRecordType,
        StartRecordIdentifier: page.NextRecordIdentifier,
      };
    }
  }

  async function listRecords(hostedZoneId: string): Promise<RecordDto[]> {
    return (await readRecordSets(hostedZoneId)).map(toRecord);
  }

  /** One batch: Route 53 applies all of its changes or none. */
  async function changeRecords(hostedZoneId: string, changes: Change[]): Promise<void> {
    await withReason(
      getClient().send(
        new ChangeResourceRecordSetsCommand({
          HostedZoneId: hostedZoneId,
          ChangeBatch: { Changes: changes },
        }),
      ),
    );
  }

  async function createRecords(hostedZoneId: string, records: NewRecord[]): Promise<void> {
    const recordSets = records.map(toResourceRecordSet);
    // Records of a routing policy share one protection, which covers their name and type
    const protections = new Map(
      records
        .filter((record) => record.isProtected)
        .map((record) => [
          toRecordKey({ ...record, setIdentifier: null }),
          { RecordName: record.name, RecordType: record.type },
        ]),
    );
    await withReportedRollback('Check the records of the hosted zone.', async (onFailure) => {
      await changeRecords(
        hostedZoneId,
        recordSets.map((set) => ({ Action: 'CREATE', ResourceRecordSet: set })),
      );
      if (protections.size === 0) return;
      onFailure(
        () =>
          changeRecords(
            hostedZoneId,
            recordSets.map((set) => ({ Action: 'DELETE', ResourceRecordSet: set })),
          ),
        'The records were created without their protection.',
      );
      await withReason(
        getClient().send(
          new CreateResourceRecordSetProtectionsCommand({
            HostedZoneId: hostedZoneId,
            Protections: [...protections.values()],
          }),
        ),
      );
    });
  }

  /** The stored record sets of these records. The emulator deletes one whatever its values are. */
  async function readUnchanged(
    hostedZoneId: string,
    records: RecordDto[],
  ): Promise<ResourceRecordSet[]> {
    const stored = new Map(
      (await readRecordSets(hostedZoneId)).map((set) => [toRecordKey(toRecord(set)), set]),
    );
    return records.map((record) => {
      const set = stored.get(toRecordKey(record));
      if (!set) throw changedSinceOpenedError(describeRecord(record), 'was removed');
      if (!isDeepStrictEqual(toRecord(set), record)) {
        throw changedSinceOpenedError(describeRecord(record));
      }
      return set;
    });
  }

  async function deleteRecords(hostedZoneId: string, records: RecordDto[]): Promise<void> {
    const recordSets = await readUnchanged(hostedZoneId, records);
    await changeRecords(
      hostedZoneId,
      recordSets.map((set) => ({ Action: 'DELETE', ResourceRecordSet: set })),
    );
  }

  /**
   * Saves what the user changed in the record that the form was opened with. A new name, type or
   * record ID makes it another record for Route 53, so the old one goes in the same batch.
   */
  async function updateRecord(
    hostedZoneId: string,
    { loaded, record, loadedGroup = [] }: RecordEdit,
  ): Promise<void> {
    const subject = describeRecord(loaded);
    const recordSets = await readRecordSets(hostedZoneId);
    const stored = recordSets.find((set) => toRecordKey(toRecord(set)) === toRecordKey(loaded));
    if (!stored) throw changedSinceOpenedError(subject, 'was removed');
    const opened = toInput(loaded);
    const edit = { current: toInput(toRecord(stored)), edited: record, loaded: opened };
    assertExactFields(subject, edit, ['values']);
    const merged = mergeEdit<RecordInput>(subject, edit, { units: targetUnits(record, opened) });
    const edited = applyRecordEdit(stored, merged);
    const isSameRecord = toRecordKey(merged) === toRecordKey(loaded);
    const changes: Change[] = isSameRecord
      ? [{ Action: 'UPSERT', ResourceRecordSet: edited }]
      : [
          { Action: 'DELETE', ResourceRecordSet: stored },
          { Action: 'CREATE', ResourceRecordSet: edited },
        ];
    await changeRecords(hostedZoneId, [
      ...changes,
      ...changesOfGroupTtl(recordSets, stored, edited, loadedGroup),
    ]);
  }

  async function testRecord(hostedZoneId: string, query: TestQuery): Promise<TestAnswerDto> {
    const answer = await getClient().send(
      new TestDNSAnswerCommand({
        HostedZoneId: hostedZoneId,
        RecordName: query.recordName,
        RecordType: query.recordType,
        ResolverIP: query.resolverIp,
        EDNS0ClientSubnetIP: query.clientSubnetIp,
        EDNS0ClientSubnetMask: query.clientSubnetMask,
      }),
    );
    return {
      recordName: toReadableName(answer.RecordName ?? query.recordName),
      recordType: answer.RecordType ?? query.recordType,
      responseCode: answer.ResponseCode ?? '',
      protocol: answer.Protocol ?? '',
      nameserver: answer.Nameserver ?? '',
      values: answer.RecordData ?? [],
    };
  }

  async function listGeoLocations(): Promise<GeoLocationDto[]> {
    const locations: GeoLocationDto[] = [];
    let start: Partial<
      Record<'StartContinentCode' | 'StartCountryCode' | 'StartSubdivisionCode', string>
    > = {};
    for (;;) {
      const page = await getClient().send(new ListGeoLocationsCommand(start));
      locations.push(...(page.GeoLocationDetailsList ?? []).map(toGeoLocation));
      if (!page.IsTruncated) return locations;
      start = {
        StartContinentCode: page.NextContinentCode,
        StartCountryCode: page.NextCountryCode,
        StartSubdivisionCode: page.NextSubdivisionCode,
      };
    }
  }

  return { listRecords, createRecords, updateRecord, deleteRecords, testRecord, listGeoLocations };
}

export type RecordsService = ReturnType<typeof createRecordsService>;
