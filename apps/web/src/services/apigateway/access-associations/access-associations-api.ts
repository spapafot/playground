import { request } from '../../../api/client';
import type {
  AccessAssociation,
  CreateAccessAssociationInput,
  ExecuteApiEndpoint,
} from './access-associations-types';

const ASSOCIATIONS_PATH = '/apigateway/domain-name-access-associations';

export const accessAssociationsApi = {
  list: async (): Promise<AccessAssociation[]> =>
    (await request<{ accessAssociations: AccessAssociation[] }>(ASSOCIATIONS_PATH))
      .accessAssociations,
  listVpcEndpoints: async (): Promise<ExecuteApiEndpoint[]> =>
    (await request<{ vpcEndpoints: ExecuteApiEndpoint[] }>(`${ASSOCIATIONS_PATH}/vpc-endpoints`))
      .vpcEndpoints,
  create: async (input: CreateAccessAssociationInput): Promise<AccessAssociation> =>
    (
      await request<{ accessAssociation: AccessAssociation }>(ASSOCIATIONS_PATH, {
        method: 'POST',
        body: input,
      })
    ).accessAssociation,
  // The ARN has slashes, so it travels in the query string
  remove: (arn: string): Promise<void> =>
    request<void>(`${ASSOCIATIONS_PATH}?arn=${encodeURIComponent(arn)}`, { method: 'DELETE' }),
};
