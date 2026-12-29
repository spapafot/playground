import {
  CreateRelationalDatabaseCommand,
  CreateRelationalDatabaseFromSnapshotCommand,
  DeleteRelationalDatabaseCommand,
  GetRelationalDatabaseCommand,
  GetRelationalDatabaseEventsCommand,
  GetRelationalDatabaseLogEventsCommand,
  GetRelationalDatabaseLogStreamsCommand,
  GetRelationalDatabaseMasterUserPasswordCommand,
  GetRelationalDatabasesCommand,
  RebootRelationalDatabaseCommand,
  StartRelationalDatabaseCommand,
  StopRelationalDatabaseCommand,
  UpdateRelationalDatabaseCommand,
  type LogEvent,
  type RelationalDatabase,
  type RelationalDatabaseEndpoint,
  type RelationalDatabaseEvent,
  type RelationalDatabasePasswordVersion,
} from '@aws-sdk/client-lightsail';
import type { LightsailContext } from '../lightsail-context.js';
import {
  type LightsailLocation,
  type LightsailTag,
  type LightsailTagInput,
  toIso,
  toLocation,
  toSdkTags,
  toTags,
} from '../lightsail-mappers.js';
import { collectPages } from '../lightsail-pages.js';

/**
 * Up to release 1.0.1407 the emulator answers the endpoint of a database as 0.0.0.0 (it listens on
 * all interfaces) with the port it listens on, which a client on this machine reaches on the
 * emulator's host. Later releases answer a name under .localhost with the usual port of the engine,
 * but still listen on a port of their listener range that no operation reports.
 */
const WILDCARD_ADDRESSES = new Set(['0.0.0.0', '::']);
const ANNOUNCED_NAME_SUFFIX = '.localhost';
// GetRelationalDatabaseEvents reads the last 60 minutes by default; 20160 (14 days) is its maximum
const MAX_EVENT_WINDOW_MINUTES = 20160;

export interface DatabaseEndpoint {
  /** Where a client on this machine connects: the emulator's host when it answers 0.0.0.0. */
  address: string;
  port: number;
  /** The address exactly as the emulator answered it. */
  emulatorAddress: string;
  /** Nothing answers on the port: the emulator listens on another one and doesn't report it. */
  hasUnknownPort: boolean;
}

export interface DatabaseSummary {
  name: string;
  arn: string | null;
  createdAt: string | null;
  location: LightsailLocation;
  /** mysql or postgres. */
  engine: string | null;
  engineVersion: string | null;
  blueprintId: string | null;
  bundleId: string | null;
  cpuCount: number | null;
  ramSizeInGb: number | null;
  diskSizeInGb: number | null;
  /** creating, available, stopping, stopped, starting, rebooting ... */
  state: string;
  /** The standby's zone; set for High Availability plans only. */
  secondaryAvailabilityZone: string | null;
  masterUsername: string | null;
  masterDatabaseName: string | null;
  /** Null while the database is being created. */
  endpoint: DatabaseEndpoint | null;
  publiclyAccessible: boolean;
  backupRetentionEnabled: boolean;
  /** hh24:mi-hh24:mi in UTC. */
  preferredBackupWindow: string | null;
  /** ddd:hh24:mi-ddd:hh24:mi in UTC. */
  preferredMaintenanceWindow: string | null;
  latestRestorableTime: string | null;
  caCertificateIdentifier: string | null;
  tags: LightsailTag[];
}

export interface DatabaseEvent {
  createdAt: string | null;
  message: string;
  categories: string[];
}

export interface DatabaseLogEvent {
  createdAt: string | null;
  message: string;
}

export interface DatabaseLogPage {
  events: DatabaseLogEvent[];
  /** Pass back as the token to read the events after this page. */
  nextForwardToken: string | null;
  nextBackwardToken: string | null;
}

export interface MasterPassword {
  value: string;
  createdAt: string | null;
}

export type PasswordVersion = Exclude<RelationalDatabasePasswordVersion, 'PENDING'>;

export interface CreateDatabaseInput {
  name: string;
  blueprintId: string;
  bundleId: string;
  availabilityZone?: string;
  masterUsername: string;
  /** Omitted: the emulator generates one, read back with getMasterPassword. */
  masterUserPassword?: string;
  masterDatabaseName: string;
  publiclyAccessible?: boolean;
  tags?: readonly LightsailTagInput[];
}

export interface CreateDatabaseFromSnapshotInput {
  name: string;
  snapshotName: string;
  /** Omitted: the bundle of the database the snapshot was taken of. */
  bundleId?: string;
  availabilityZone?: string;
  publiclyAccessible?: boolean;
  tags?: readonly LightsailTagInput[];
}

export interface DeleteDatabaseOptions {
  /** Omitted: the database is deleted without a final snapshot. */
  finalSnapshotName?: string;
}

export interface UpdateDatabaseInput {
  publiclyAccessible?: boolean;
  backupRetentionEnabled?: boolean;
  preferredBackupWindow?: string;
  preferredMaintenanceWindow?: string;
  rotateMasterUserPassword?: boolean;
  masterUserPassword?: string;
}

export interface LogEventsQuery {
  streamName: string;
  /** A nextForwardToken from an earlier page; omitted reads from the oldest event. */
  token?: string;
}

export function toDatabaseEndpoint(
  endpoint: RelationalDatabaseEndpoint | undefined,
  emulatorHost: string,
): DatabaseEndpoint | null {
  if (!endpoint?.address || endpoint.port === undefined) return null;
  return {
    address: WILDCARD_ADDRESSES.has(endpoint.address) ? emulatorHost : endpoint.address,
    port: endpoint.port,
    emulatorAddress: endpoint.address,
    hasUnknownPort: endpoint.address.toLowerCase().endsWith(ANNOUNCED_NAME_SUFFIX),
  };
}

export function toDatabaseSummary(
  database: RelationalDatabase,
  region: string,
  emulatorHost: string,
): DatabaseSummary {
  return {
    name: database.name ?? '',
    arn: database.arn ?? null,
    createdAt: toIso(database.createdAt),
    location: toLocation(database.location, region),
    engine: database.engine ?? null,
    engineVersion: database.engineVersion ?? null,
    blueprintId: database.relationalDatabaseBlueprintId ?? null,
    bundleId: database.relationalDatabaseBundleId ?? null,
    cpuCount: database.hardware?.cpuCount ?? null,
    ramSizeInGb: database.hardware?.ramSizeInGb ?? null,
    diskSizeInGb: database.hardware?.diskSizeInGb ?? null,
    state: database.state ?? 'unknown',
    secondaryAvailabilityZone: database.secondaryAvailabilityZone ?? null,
    masterUsername: database.masterUsername ?? null,
    masterDatabaseName: database.masterDatabaseName ?? null,
    endpoint: toDatabaseEndpoint(database.masterEndpoint, emulatorHost),
    publiclyAccessible: database.publiclyAccessible ?? false,
    backupRetentionEnabled: database.backupRetentionEnabled ?? false,
    preferredBackupWindow: database.preferredBackupWindow ?? null,
    preferredMaintenanceWindow: database.preferredMaintenanceWindow ?? null,
    latestRestorableTime: toIso(database.latestRestorableTime),
    caCertificateIdentifier: database.caCertificateIdentifier ?? null,
    tags: toTags(database.tags),
  };
}

export function toDatabaseEvent(event: RelationalDatabaseEvent): DatabaseEvent {
  return {
    createdAt: toIso(event.createdAt),
    message: event.message ?? '',
    categories: event.eventCategories ?? [],
  };
}

export function toDatabaseLogEvent(event: LogEvent): DatabaseLogEvent {
  return { createdAt: toIso(event.createdAt), message: event.message ?? '' };
}

/**
 * UpdateRelationalDatabase's parameters for the changes asked for. Backup retention is two
 * flags in the API (enable / disable); every change applies at once instead of at the next
 * maintenance window, as the console's edits do.
 */
export function toUpdateParameters(name: string, changes: UpdateDatabaseInput) {
  return {
    relationalDatabaseName: name,
    publiclyAccessible: changes.publiclyAccessible,
    enableBackupRetention: changes.backupRetentionEnabled === true ? true : undefined,
    disableBackupRetention: changes.backupRetentionEnabled === false ? true : undefined,
    preferredBackupWindow: changes.preferredBackupWindow,
    preferredMaintenanceWindow: changes.preferredMaintenanceWindow,
    rotateMasterUserPassword: changes.rotateMasterUserPassword,
    masterUserPassword: changes.masterUserPassword,
    applyImmediately: true,
  };
}

export async function listDatabases(context: LightsailContext): Promise<DatabaseSummary[]> {
  const databases = await collectPages(async (pageToken) => {
    const output = await context.lightsail().send(new GetRelationalDatabasesCommand({ pageToken }));
    return { items: output.relationalDatabases, nextPageToken: output.nextPageToken };
  });
  return databases.map((database) =>
    toDatabaseSummary(database, context.region, context.emulatorHost),
  );
}

export async function getDatabase(
  context: LightsailContext,
  name: string,
): Promise<DatabaseSummary> {
  const output = await context
    .lightsail()
    .send(new GetRelationalDatabaseCommand({ relationalDatabaseName: name }));
  return toDatabaseSummary(
    output.relationalDatabase ?? { name },
    context.region,
    context.emulatorHost,
  );
}

export async function createDatabase(
  context: LightsailContext,
  input: CreateDatabaseInput,
): Promise<DatabaseSummary> {
  await context.lightsail().send(
    new CreateRelationalDatabaseCommand({
      relationalDatabaseName: input.name,
      relationalDatabaseBlueprintId: input.blueprintId,
      relationalDatabaseBundleId: input.bundleId,
      availabilityZone: input.availabilityZone,
      masterUsername: input.masterUsername,
      masterUserPassword: input.masterUserPassword,
      masterDatabaseName: input.masterDatabaseName,
      publiclyAccessible: input.publiclyAccessible,
      tags: toSdkTags(input.tags),
    }),
  );
  return getDatabase(context, input.name);
}

export async function createDatabaseFromSnapshot(
  context: LightsailContext,
  input: CreateDatabaseFromSnapshotInput,
): Promise<DatabaseSummary> {
  await context.lightsail().send(
    new CreateRelationalDatabaseFromSnapshotCommand({
      relationalDatabaseName: input.name,
      relationalDatabaseSnapshotName: input.snapshotName,
      relationalDatabaseBundleId: input.bundleId,
      availabilityZone: input.availabilityZone,
      publiclyAccessible: input.publiclyAccessible,
      tags: toSdkTags(input.tags),
    }),
  );
  return getDatabase(context, input.name);
}

export async function deleteDatabase(
  context: LightsailContext,
  name: string,
  { finalSnapshotName }: DeleteDatabaseOptions,
): Promise<void> {
  // Lightsail's skipFinalSnapshot defaults to false and then needs a snapshot name
  await context.lightsail().send(
    new DeleteRelationalDatabaseCommand({
      relationalDatabaseName: name,
      skipFinalSnapshot: finalSnapshotName === undefined,
      finalRelationalDatabaseSnapshotName: finalSnapshotName,
    }),
  );
}

export async function startDatabase(context: LightsailContext, name: string): Promise<void> {
  await context
    .lightsail()
    .send(new StartRelationalDatabaseCommand({ relationalDatabaseName: name }));
}

export async function stopDatabase(context: LightsailContext, name: string): Promise<void> {
  await context
    .lightsail()
    .send(new StopRelationalDatabaseCommand({ relationalDatabaseName: name }));
}

export async function rebootDatabase(context: LightsailContext, name: string): Promise<void> {
  await context
    .lightsail()
    .send(new RebootRelationalDatabaseCommand({ relationalDatabaseName: name }));
}

export async function updateDatabase(
  context: LightsailContext,
  name: string,
  changes: UpdateDatabaseInput,
): Promise<void> {
  await context
    .lightsail()
    .send(new UpdateRelationalDatabaseCommand(toUpdateParameters(name, changes)));
}

/** The master user's password; PREVIOUS answers NotFoundException until it has changed once. */
export async function getMasterPassword(
  context: LightsailContext,
  name: string,
  version: PasswordVersion,
): Promise<MasterPassword> {
  const output = await context.lightsail().send(
    new GetRelationalDatabaseMasterUserPasswordCommand({
      relationalDatabaseName: name,
      passwordVersion: version,
    }),
  );
  return { value: output.masterUserPassword ?? '', createdAt: toIso(output.createdAt) };
}

/** Every event of the last 14 days (the API's longest window), oldest first. */
export async function listDatabaseEvents(
  context: LightsailContext,
  name: string,
): Promise<DatabaseEvent[]> {
  const events = await collectPages(async (pageToken) => {
    const output = await context.lightsail().send(
      new GetRelationalDatabaseEventsCommand({
        relationalDatabaseName: name,
        durationInMinutes: MAX_EVENT_WINDOW_MINUTES,
        pageToken,
      }),
    );
    return { items: output.relationalDatabaseEvents, nextPageToken: output.nextPageToken };
  });
  return events.map(toDatabaseEvent);
}

/** The full stream names, for example error/mysql-error-running.log or error/postgresql.log. */
export async function listLogStreams(context: LightsailContext, name: string): Promise<string[]> {
  const output = await context
    .lightsail()
    .send(new GetRelationalDatabaseLogStreamsCommand({ relationalDatabaseName: name }));
  return output.logStreams ?? [];
}

/** One page of a log stream, read forward from the oldest event or from a forward token. */
export async function getLogEvents(
  context: LightsailContext,
  name: string,
  { streamName, token }: LogEventsQuery,
): Promise<DatabaseLogPage> {
  const output = await context.lightsail().send(
    new GetRelationalDatabaseLogEventsCommand({
      relationalDatabaseName: name,
      logStreamName: streamName,
      startFromHead: token === undefined ? true : undefined,
      pageToken: token,
    }),
  );
  return {
    events: (output.resourceLogEvents ?? []).map(toDatabaseLogEvent),
    nextForwardToken: output.nextForwardToken ?? null,
    nextBackwardToken: output.nextBackwardToken ?? null,
  };
}
