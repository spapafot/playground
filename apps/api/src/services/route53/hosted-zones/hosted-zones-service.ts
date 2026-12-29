import {
  AssociateVPCWithHostedZoneCommand,
  type ChangeGuardrail,
  CreateHostedZoneCommand,
  DeleteHostedZoneCommand,
  DisassociateVPCFromHostedZoneCommand,
  GetHostedZoneCommand,
  type GetHostedZoneResponse,
  type HostedZone,
  type HostedZoneTier,
  paginateListHostedZones,
  type Route53Client,
  UpdateHostedZoneCommentCommand,
  UpdateHostedZoneFeaturesCommand,
  type VPC,
  type VPCRegion,
} from '@aws-sdk/client-route-53';
import { randomUUID } from 'node:crypto';
import { mergeEdit } from '../../shared/merge-edit.js';
import type { TagMap } from '../../shared/save-tags.js';
import { withRollback } from '../../shared/with-rollback.js';
import { assertExactFields } from '../exact-fields.js';
import { toHostedZoneId, toReadableName, withoutFinalDot } from '../resource-names.js';
import type { TagsService } from '../tags/tags-service.js';

const TAG_TYPE = 'hostedzone';

export interface AssociatedVpc {
  vpcId: string;
  region: string;
}

export interface HostedZoneSummary {
  /** Without the "/hostedzone/" that Route 53 puts in front. */
  id: string;
  /** Without the dot at its end. */
  name: string;
  isPrivate: boolean;
  tier: HostedZoneTier;
  recordCount: number;
  description: string | null;
  /** The service that made the zone, null for one that a user made. */
  createdByService: string | null;
}

export interface HostedZoneDetail extends HostedZoneSummary {
  nameServers: string[];
  vpcs: AssociatedVpc[];
  isPublicDnsFallbackEnabled: boolean;
  acceleratedRecovery: { status: string; failureReason: string | null };
  changeHistory: { isEnabled: boolean; retentionStartsAt: string | null };
  /** By name. A private zone lists a check only after it was switched on once. */
  guardrails: Record<string, 'ENABLED' | 'DISABLED'>;
}

export interface CreateHostedZoneInput {
  name: string;
  description: string | null;
  isPrivate: boolean;
  tier: HostedZoneTier;
  isPublicDnsFallbackEnabled: boolean;
  vpcs: AssociatedVpc[];
  tags: TagMap;
}

/** The settings of the edit page. The last two belong to private zones. */
export interface HostedZoneSettings {
  description: string | null;
  tags: TagMap;
  isPublicDnsFallbackEnabled?: boolean;
  vpcs?: AssociatedVpc[];
}

export function toHostedZoneSummary(zone: HostedZone): HostedZoneSummary {
  return {
    id: toHostedZoneId(zone.Id),
    name: toReadableName(zone.Name ?? ''),
    isPrivate: zone.Config?.PrivateZone ?? false,
    tier: zone.Config?.HostedZoneTier ?? 'STANDARD',
    recordCount: zone.ResourceRecordSetCount ?? 0,
    description: zone.Config?.Comment || null,
    createdByService: zone.LinkedService?.ServicePrincipal ?? null,
  };
}

function toGuardrails(guardrails: ChangeGuardrail[] | undefined): HostedZoneDetail['guardrails'] {
  return Object.fromEntries(
    (guardrails ?? []).map((guardrail) => [guardrail.Name ?? '', guardrail.Status ?? 'DISABLED']),
  );
}

function toHostedZoneDetail(response: GetHostedZoneResponse): HostedZoneDetail {
  const features = response.HostedZone?.Features;
  return {
    ...toHostedZoneSummary(response.HostedZone as HostedZone),
    nameServers: (response.DelegationSet?.NameServers ?? []).map(withoutFinalDot),
    vpcs: (response.VPCs ?? []).map((vpc) => ({
      vpcId: vpc.VPCId ?? '',
      region: vpc.VPCRegion ?? '',
    })),
    isPublicDnsFallbackEnabled: features?.PublicDNSFallbackStatus === 'ENABLED',
    acceleratedRecovery: {
      status: features?.AcceleratedRecoveryStatus ?? 'DISABLED',
      failureReason: features?.FailureReasons?.AcceleratedRecovery ?? null,
    },
    changeHistory: {
      isEnabled: features?.ChangeHistory?.Status === 'ENABLED',
      retentionStartsAt: features?.ChangeHistory?.RetentionStartsAt?.toISOString() ?? null,
    },
    guardrails: toGuardrails(features?.ChangeGuardrails),
  };
}

function toVpc({ vpcId, region }: AssociatedVpc): VPC {
  return { VPCId: vpcId, VPCRegion: region as VPCRegion };
}

function isIn(vpcs: readonly AssociatedVpc[], vpc: AssociatedVpc): boolean {
  return vpcs.some((other) => other.vpcId === vpc.vpcId && other.region === vpc.region);
}

export function createHostedZonesService(getClient: () => Route53Client, tags: TagsService) {
  async function listHostedZones(): Promise<HostedZoneSummary[]> {
    const zones: HostedZoneSummary[] = [];
    for await (const page of paginateListHostedZones({ client: getClient() }, {})) {
      zones.push(...(page.HostedZones ?? []).map(toHostedZoneSummary));
    }
    return zones;
  }

  async function countHostedZones(): Promise<number> {
    return (await listHostedZones()).length;
  }

  async function getHostedZone(id: string): Promise<HostedZoneDetail> {
    return toHostedZoneDetail(await getClient().send(new GetHostedZoneCommand({ Id: id })));
  }

  async function associateVpc(id: string, vpc: AssociatedVpc): Promise<void> {
    await getClient().send(
      new AssociateVPCWithHostedZoneCommand({ HostedZoneId: id, VPC: toVpc(vpc) }),
    );
  }

  async function disassociateVpc(id: string, vpc: AssociatedVpc): Promise<void> {
    await getClient().send(
      new DisassociateVPCFromHostedZoneCommand({ HostedZoneId: id, VPC: toVpc(vpc) }),
    );
  }

  async function deleteHostedZone(id: string): Promise<void> {
    await getClient().send(new DeleteHostedZoneCommand({ Id: id }));
  }

  async function createHostedZone(input: CreateHostedZoneInput): Promise<HostedZoneDetail> {
    // A create takes one VPC, the others are associated after it
    const [firstVpc, ...otherVpcs] = input.isPrivate ? input.vpcs : [];
    return withRollback(async (onFailure) => {
      const response = await getClient().send(
        new CreateHostedZoneCommand({
          Name: input.name,
          CallerReference: randomUUID(),
          VPC: firstVpc ? toVpc(firstVpc) : undefined,
          HostedZoneConfig: {
            Comment: input.description ?? undefined,
            PrivateZone: input.isPrivate,
            HostedZoneTier: input.tier,
          },
          EnablePublicDNSFallback:
            input.isPrivate && input.isPublicDnsFallbackEnabled ? true : undefined,
        }),
      );
      const id = toHostedZoneId(response.HostedZone?.Id);
      onFailure(() => deleteHostedZone(id));
      for (const vpc of otherVpcs) await associateVpc(id, vpc);
      if (Object.keys(input.tags).length > 0) {
        await tags.saveTags(TAG_TYPE, id, { tags: input.tags, loaded: {} });
      }
      return getHostedZone(id);
    });
  }

  async function saveComment(id: string, comment: string | null): Promise<void> {
    await getClient().send(
      new UpdateHostedZoneCommentCommand({ Id: id, Comment: comment ?? undefined }),
    );
  }

  async function savePublicDnsFallback(id: string, isEnabled: boolean): Promise<void> {
    await getClient().send(
      new UpdateHostedZoneFeaturesCommand({ HostedZoneId: id, EnablePublicDNSFallback: isEnabled }),
    );
  }

  /** Saves what the user changed. When a step is refused, the finished ones are taken back. */
  async function updateHostedZone(
    id: string,
    { loaded, ...edited }: HostedZoneSettings & { loaded: HostedZoneSettings },
  ): Promise<void> {
    const zone = await getHostedZone(id);
    const subject = `The hosted zone ${zone.name}`;
    const texts = {
      current: { description: zone.description },
      edited: { description: edited.description },
      loaded: { description: loaded.description },
    };
    assertExactFields(subject, texts, ['description']);
    const { description } = mergeEdit(subject, texts);
    const addedVpcs = (edited.vpcs ?? []).filter(
      (vpc) => !isIn(loaded.vpcs ?? [], vpc) && !isIn(zone.vpcs, vpc),
    );
    const removedVpcs = (loaded.vpcs ?? []).filter(
      (vpc) => !isIn(edited.vpcs ?? [], vpc) && isIn(zone.vpcs, vpc),
    );
    const isFallbackChanged =
      edited.isPublicDnsFallbackEnabled !== loaded.isPublicDnsFallbackEnabled &&
      edited.isPublicDnsFallbackEnabled !== zone.isPublicDnsFallbackEnabled;
    await withRollback(async (onFailure) => {
      if (description !== zone.description) {
        await saveComment(id, description);
        onFailure(() => saveComment(id, zone.description));
      }
      if (isFallbackChanged) {
        await savePublicDnsFallback(id, edited.isPublicDnsFallbackEnabled ?? false);
        onFailure(() => savePublicDnsFallback(id, zone.isPublicDnsFallbackEnabled));
      }
      // Adding first, because a private zone always keeps at least one VPC
      for (const vpc of addedVpcs) {
        await associateVpc(id, vpc);
        onFailure(() => disassociateVpc(id, vpc));
      }
      for (const vpc of removedVpcs) {
        await disassociateVpc(id, vpc);
        onFailure(() => associateVpc(id, vpc));
      }
      await tags.saveTags(TAG_TYPE, id, { tags: edited.tags, loaded: loaded.tags });
    });
  }

  return {
    listHostedZones,
    countHostedZones,
    getHostedZone,
    createHostedZone,
    updateHostedZone,
    deleteHostedZone,
  };
}

export type HostedZonesService = ReturnType<typeof createHostedZonesService>;
