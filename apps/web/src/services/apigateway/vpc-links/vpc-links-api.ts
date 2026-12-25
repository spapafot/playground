import { request } from '../../../api/client';
import type {
  CreateHttpVpcLinkInput,
  CreateRestVpcLinkInput,
  HttpVpcLink,
  RestVpcLink,
  VpcLinkChanges,
  VpcLinkKind,
  VpcLinkNetwork,
} from './vpc-links-types';

const VPC_LINKS_PATH = '/apigateway/vpc-links';

function linkPath(kind: VpcLinkKind, vpcLinkId: string): string {
  return `${VPC_LINKS_PATH}/${kind}/${encodeURIComponent(vpcLinkId)}`;
}

export const vpcLinksApi = {
  listRest: async (): Promise<RestVpcLink[]> =>
    (await request<{ vpcLinks: RestVpcLink[] }>(`${VPC_LINKS_PATH}/rest`)).vpcLinks,
  listHttp: async (): Promise<HttpVpcLink[]> =>
    (await request<{ vpcLinks: HttpVpcLink[] }>(`${VPC_LINKS_PATH}/http`)).vpcLinks,
  getNetwork: async (): Promise<VpcLinkNetwork> =>
    (await request<{ network: VpcLinkNetwork }>(`${VPC_LINKS_PATH}/network`)).network,
  createRest: async (input: CreateRestVpcLinkInput): Promise<RestVpcLink> =>
    (
      await request<{ vpcLink: RestVpcLink }>(`${VPC_LINKS_PATH}/rest`, {
        method: 'POST',
        body: input,
      })
    ).vpcLink,
  createHttp: async (input: CreateHttpVpcLinkInput): Promise<HttpVpcLink> =>
    (
      await request<{ vpcLink: HttpVpcLink }>(`${VPC_LINKS_PATH}/http`, {
        method: 'POST',
        body: input,
      })
    ).vpcLink,
  update: async (
    kind: VpcLinkKind,
    vpcLinkId: string,
    changes: VpcLinkChanges,
  ): Promise<RestVpcLink | HttpVpcLink> =>
    (
      await request<{ vpcLink: RestVpcLink | HttpVpcLink }>(linkPath(kind, vpcLinkId), {
        method: 'PATCH',
        body: changes,
      })
    ).vpcLink,
  remove: (kind: VpcLinkKind, vpcLinkId: string): Promise<void> =>
    request<void>(linkPath(kind, vpcLinkId), { method: 'DELETE' }),
};
