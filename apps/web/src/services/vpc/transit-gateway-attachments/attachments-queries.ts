import { useQuery } from '@tanstack/react-query';

import type { ApiError } from '../../../api/client';
import { createResourceQueries } from '../resource-queries';
import { useVpcMutation } from '../vpc-mutations';
import { type VpcQueryArea, vpcQueryKeys } from '../vpc-query-keys';
import {
  attachmentsApi,
  type TransitGatewayAttachmentDetail,
  type TransitGatewayAttachmentSummary,
  type VpcAttachmentSettings,
} from './attachments-api';

const AREA = 'transit-gateway-attachments';
/** Associations and propagations come and go with an attachment, and Delete VPC counts it. */
const AFFECTED_AREAS: readonly VpcQueryArea[] = ['transit-gateway-route-tables', 'vpcs'];
const POLL_INTERVAL_MS = 1500;
const CHANGING_STATES: ReadonlySet<string | null> = new Set([
  'initiating',
  'pending',
  'modifying',
  'deleting',
  'associating',
  'disassociating',
]);

function isChanging({ state, associationState }: TransitGatewayAttachmentSummary): boolean {
  return CHANGING_STATES.has(state) || CHANGING_STATES.has(associationState);
}

export const {
  useList: useTransitGatewayAttachments,
  useCreate: useCreateVpcAttachment,
  useDelete: useDeleteTransitGatewayAttachment,
} = createResourceQueries({
  area: AREA,
  api: attachmentsApi,
  alsoChanges: AFFECTED_AREAS,
  isChanging,
});

export function useTransitGatewayAttachment(id: string) {
  return useQuery<TransitGatewayAttachmentDetail, ApiError>({
    queryKey: vpcQueryKeys.resource(AREA, id),
    queryFn: () => attachmentsApi.getDetail(id),
    enabled: id !== '',
    refetchInterval: ({ state }) =>
      state.data !== undefined && isChanging(state.data) ? POLL_INTERVAL_MS : false,
  });
}

export function useUpdateVpcAttachment(id: string) {
  return useVpcMutation((settings: VpcAttachmentSettings) => attachmentsApi.update(id, settings), {
    vpc: [AREA],
  });
}
