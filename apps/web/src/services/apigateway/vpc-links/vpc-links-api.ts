import { request } from '../../../api/client';
import type {
  CreateHttpVpcLinkInput,
  CreateRestVpcLinkInput,
  HttpVpcLink,
  RestVpcLink,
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
  updateRest: async (
    vpcLinkId: string,
    input: { name: string; description: string },
  ): Promise<RestVpcLink> =>
    (
      await request<{ vpcLink: RestVpcLink }>(linkPath('rest', vpcLinkId), {
        method: 'PATCH',
        body: input,
      })
    ).vpcLink,
  updateHttp: async (vpcLinkId: string, input: { name: string }): Promise<HttpVpcLink> =>
    (
      await request<{ vpcLink: HttpVpcLink }>(linkPath('http', vpcLinkId), {
        method: 'PATCH',
        body: input,
      })
    ).vpcLink,
  remove: (kind: VpcLinkKind, vpcLinkId: string): Promise<void> =>
    request<void>(linkPath(kind, vpcLinkId), { method: 'DELETE' }),
};
