import {
  type ChangeBatchSummary,
  type ChangeGuardrailName,
  type HostedZoneTier,
  ListHostedZoneChangeBatchesCommand,
  ListResourceRecordSetChangesCommand,
  type ResourceRecordSetChange,
  type Route53Client,
  UpdateHostedZoneFeaturesCommand,
  UpdateHostedZoneTierCommand,
} from '@aws-sdk/client-route-53';
import { toRecord } from '../records/record-mappers.js';
import type { RecordDto } from '../records/record-types.js';
import { withReason } from '../route53-errors.js';

export type GuardrailStatuses = Partial<Record<ChangeGuardrailName, 'ENABLED' | 'DISABLED'>>;

export interface ChangeBatchDto {
  changeId: string;
  operation: string;
  submittedAt: string | null;
  submittedBy: string | null;
  requestId: string | null;
  comment: string | null;
  changeCount: number;
}

export interface RecordChangeDto {
  changeId: string;
  operation: string;
  submittedAt: string | null;
  submittedBy: string | null;
  action: string;
  record: RecordDto;
}

function toChangeBatch(summary: ChangeBatchSummary): ChangeBatchDto {
  return {
    changeId: summary.ChangeId ?? '',
    operation: summary.Operation ?? '',
    submittedAt: summary.SubmittedAt?.toISOString() ?? null,
    submittedBy: summary.SubmittedBy ?? null,
    requestId: summary.RequestId ?? null,
    comment: summary.Comment || null,
    changeCount: summary.ChangeCount ?? 0,
  };
}

function toRecordChange(change: ResourceRecordSetChange): RecordChangeDto {
  return {
    changeId: change.ChangeId ?? '',
    operation: change.Operation ?? '',
    submittedAt: change.SubmittedAt?.toISOString() ?? null,
    submittedBy: change.SubmittedBy ?? null,
    action: change.Action ?? '',
    record: toRecord(change.ResourceRecordSet ?? { Name: undefined, Type: undefined }),
  };
}

/** The settings of a zone that its tier decides about, and the history of its changes. */
export function createFeaturesService(getClient: () => Route53Client) {
  async function changeTier(hostedZoneId: string, tier: HostedZoneTier): Promise<void> {
    await withReason(
      getClient().send(
        new UpdateHostedZoneTierCommand({ HostedZoneId: hostedZoneId, HostedZoneTier: tier }),
      ),
    );
  }

  /** One call, so the emulator takes all of the checks or none. */
  async function saveGuardrails(hostedZoneId: string, statuses: GuardrailStatuses): Promise<void> {
    const guardrails = Object.entries(statuses) as Array<
      [ChangeGuardrailName, 'ENABLED' | 'DISABLED']
    >;
    if (guardrails.length === 0) return;
    await withReason(
      getClient().send(
        new UpdateHostedZoneFeaturesCommand({
          HostedZoneId: hostedZoneId,
          ChangeGuardrails: guardrails.map(([Name, Status]) => ({ Name, Status })),
        }),
      ),
    );
  }

  async function setAcceleratedRecovery(hostedZoneId: string, isEnabled: boolean): Promise<void> {
    await withReason(
      getClient().send(
        new UpdateHostedZoneFeaturesCommand({
          HostedZoneId: hostedZoneId,
          EnableAcceleratedRecovery: isEnabled,
        }),
      ),
    );
  }

  async function listChangeBatches(hostedZoneId: string): Promise<ChangeBatchDto[]> {
    const batches: ChangeBatchDto[] = [];
    let token: string | undefined;
    do {
      const page = await getClient().send(
        new ListHostedZoneChangeBatchesCommand({ HostedZoneId: hostedZoneId, NextToken: token }),
      );
      batches.push(...(page.ChangeBatchSummaries ?? []).map(toChangeBatch));
      token = page.NextToken;
    } while (token);
    return batches;
  }

  async function listRecordChanges(hostedZoneId: string): Promise<RecordChangeDto[]> {
    const changes: RecordChangeDto[] = [];
    let token: string | undefined;
    do {
      const page = await getClient().send(
        new ListResourceRecordSetChangesCommand({ HostedZoneId: hostedZoneId, NextToken: token }),
      );
      changes.push(...(page.ResourceRecordSetChanges ?? []).map(toRecordChange));
      token = page.NextToken;
    } while (token);
    return changes;
  }

  return {
    changeTier,
    saveGuardrails,
    setAcceleratedRecovery,
    listChangeBatches,
    listRecordChanges,
  };
}

export type FeaturesService = ReturnType<typeof createFeaturesService>;
