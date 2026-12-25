import {
  type Archive,
  CreateArchiveCommand,
  DeleteArchiveCommand,
  DescribeArchiveCommand,
  ListArchivesCommand,
  UpdateArchiveCommand,
} from '@aws-sdk/client-eventbridge';
import { assertNotChangedByBoth } from '../../shared/merge-edit.js';
import { emptyToNull, PAGE_SIZE } from '../eventbridge-common.js';
import type { EventBridgeContext } from '../eventbridge-context.js';

const EVENT_BUS_RESOURCE = ':event-bus/';

export interface ArchiveSummary {
  name: string;
  eventBusName: string;
  /** For example ENABLED, DISABLED, CREATING or CREATE_FAILED. */
  state: string;
  /** Null keeps the events forever. */
  retentionDays: number | null;
  eventCount: number;
  sizeInBytes: number;
  createdAt: string | null;
}

export interface ArchiveDetail extends ArchiveSummary {
  arn: string;
  stateReason: string | null;
  description: string | null;
  /** Null when the archive keeps every event of the bus. */
  eventPattern: string | null;
  kmsKeyIdentifier: string | null;
}

/** What an archive can change later. */
export interface ArchiveSettings {
  description?: string;
  eventPattern?: string;
  retentionDays?: number;
  kmsKeyIdentifier?: string;
}

export interface CreateArchiveInput extends ArchiveSettings {
  name: string;
  eventBusName: string;
}

export function eventBusNameFromArn(arn: string | undefined): string {
  return arn?.split(EVENT_BUS_RESOURCE)[1] ?? '';
}

export function eventBusArn(
  { region }: EventBridgeContext,
  accountId: string,
  name: string,
): string {
  return `arn:aws:events:${region}:${accountId}${EVENT_BUS_RESOURCE}${name}`;
}

export function toArchiveSummary(archive: Archive): ArchiveSummary {
  return {
    name: archive.ArchiveName ?? '',
    eventBusName: eventBusNameFromArn(archive.EventSourceArn),
    state: archive.State ?? '',
    retentionDays: archive.RetentionDays || null,
    eventCount: archive.EventCount ?? 0,
    sizeInBytes: archive.SizeBytes ?? 0,
    createdAt: archive.CreationTime?.toISOString() ?? null,
  };
}

export async function listArchives(context: EventBridgeContext): Promise<ArchiveSummary[]> {
  const archives: ArchiveSummary[] = [];
  let nextToken: string | undefined;
  do {
    const page = await context
      .eventbridge()
      .send(new ListArchivesCommand({ Limit: PAGE_SIZE, NextToken: nextToken }));
    archives.push(...(page.Archives ?? []).map(toArchiveSummary));
    nextToken = page.NextToken;
  } while (nextToken);
  return archives;
}

export async function getArchive(
  context: EventBridgeContext,
  name: string,
): Promise<ArchiveDetail> {
  const archive = await context
    .eventbridge()
    .send(new DescribeArchiveCommand({ ArchiveName: name }));
  return {
    ...toArchiveSummary(archive),
    arn: archive.ArchiveArn ?? '',
    stateReason: emptyToNull(archive.StateReason),
    description: emptyToNull(archive.Description),
    eventPattern: emptyToNull(archive.EventPattern),
    kmsKeyIdentifier: emptyToNull(archive.KmsKeyIdentifier),
  };
}

export async function createArchive(
  context: EventBridgeContext,
  { name, eventBusName, ...settings }: CreateArchiveInput,
): Promise<string> {
  const response = await context.eventbridge().send(
    new CreateArchiveCommand({
      ArchiveName: name,
      EventSourceArn: eventBusArn(context, await context.getAccountId(), eventBusName),
      Description: settings.description,
      EventPattern: settings.eventPattern,
      RetentionDays: settings.retentionDays,
      KmsKeyIdentifier: settings.kmsKeyIdentifier,
    }),
  );
  return response.ArchiveArn ?? '';
}

/** Changes only what the user changed since `loaded`, but no pattern that changed elsewhere too. */
export async function updateArchive(
  context: EventBridgeContext,
  name: string,
  edited: ArchiveSettings,
  loaded?: ArchiveSettings,
): Promise<string> {
  const isEdited = (field: keyof ArchiveSettings) => !loaded || edited[field] !== loaded[field];
  if (loaded && isEdited('eventPattern')) {
    const { eventPattern } = await getArchive(context, name);
    const current = { eventPattern: eventPattern ?? undefined };
    assertNotChangedByBoth<Pick<ArchiveSettings, 'eventPattern'>>(
      `The event pattern of the archive ${name}`,
      { current, edited, loaded },
      ['eventPattern'],
    );
  }
  // UpdateArchive keeps what is left out, so a cleared setting is sent as an empty value
  const response = await context.eventbridge().send(
    new UpdateArchiveCommand({
      ArchiveName: name,
      Description: isEdited('description') ? (edited.description ?? '') : undefined,
      EventPattern: isEdited('eventPattern') ? (edited.eventPattern ?? '') : undefined,
      RetentionDays: isEdited('retentionDays') ? (edited.retentionDays ?? 0) : undefined,
      KmsKeyIdentifier: isEdited('kmsKeyIdentifier') ? (edited.kmsKeyIdentifier ?? '') : undefined,
    }),
  );
  return response.ArchiveArn ?? '';
}

export async function deleteArchive(context: EventBridgeContext, name: string): Promise<void> {
  await context.eventbridge().send(new DeleteArchiveCommand({ ArchiveName: name }));
}
