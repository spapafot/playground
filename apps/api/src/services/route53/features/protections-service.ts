import {
  CreateResourceRecordSetProtectionsCommand,
  DeleteResourceRecordSetProtectionsCommand,
  ListResourceRecordSetProtectionsCommand,
  type Route53Client,
  type RRType,
} from '@aws-sdk/client-route-53';
import { toReadableName } from '../resource-names.js';
import { withReason } from '../route53-errors.js';

export interface RecordProtection {
  recordName: string;
  recordType: RRType;
  comment: string | null;
}

export function createProtectionsService(getClient: () => Route53Client) {
  async function listProtections(hostedZoneId: string): Promise<RecordProtection[]> {
    const protections: RecordProtection[] = [];
    let token: string | undefined;
    do {
      const page = await getClient().send(
        new ListResourceRecordSetProtectionsCommand({
          HostedZoneId: hostedZoneId,
          NextToken: token,
        }),
      );
      protections.push(
        ...(page.ResourceRecordSetProtections ?? []).map((protection) => ({
          recordName: toReadableName(protection.RecordName ?? ''),
          recordType: protection.RecordType as RRType,
          comment: protection.Comment || null,
        })),
      );
      token = page.NextToken;
    } while (token);
    return protections;
  }

  async function addProtections(
    hostedZoneId: string,
    protections: RecordProtection[],
  ): Promise<void> {
    await withReason(
      getClient().send(
        new CreateResourceRecordSetProtectionsCommand({
          HostedZoneId: hostedZoneId,
          Protections: protections.map(({ recordName, recordType, comment }) => ({
            RecordName: recordName,
            RecordType: recordType,
            Comment: comment ?? undefined,
          })),
        }),
      ),
    );
  }

  async function removeProtections(
    hostedZoneId: string,
    protections: Array<Pick<RecordProtection, 'recordName' | 'recordType'>>,
  ): Promise<void> {
    await withReason(
      getClient().send(
        new DeleteResourceRecordSetProtectionsCommand({
          HostedZoneId: hostedZoneId,
          Protections: protections.map(({ recordName, recordType }) => ({
            RecordName: recordName,
            RecordType: recordType,
          })),
        }),
      ),
    );
  }

  return { listProtections, addProtections, removeProtections };
}

export type ProtectionsService = ReturnType<typeof createProtectionsService>;
