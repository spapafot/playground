import {
  CreateDomainNameAccessAssociationCommand,
  DeleteDomainNameAccessAssociationCommand,
  type DomainNameAccessAssociation as AccessAssociationShape,
  GetDomainNameAccessAssociationsCommand,
} from '@aws-sdk/client-api-gateway';
import { DescribeVpcEndpointsCommand } from '@aws-sdk/client-ec2';
import type { ApigatewayContext } from '../apigateway-context.js';

// The private domain name inside an association ARN: .../domainnames/<name>+<id>
const DOMAIN_ARN_SUFFIX = /\/domainnames\/([^/]+)$/;

export interface AccessAssociation {
  arn: string;
  domainNameArn: string;
  /** The private domain name's key (name+ID), or null when the ARN has another shape. */
  domainKey: string | null;
  sourceType: string;
  source: string;
}

export interface ExecuteApiEndpoint {
  id: string;
  vpcId: string | null;
  state: string | null;
}

export function toAccessAssociation(association: AccessAssociationShape): AccessAssociation {
  const domainNameArn = association.domainNameArn ?? '';
  return {
    arn: association.domainNameAccessAssociationArn ?? '',
    domainNameArn,
    domainKey: DOMAIN_ARN_SUFFIX.exec(domainNameArn)?.[1] ?? null,
    sourceType: association.accessAssociationSourceType ?? 'VPCE',
    source: association.accessAssociationSource ?? '',
  };
}

export function createAccessAssociationsService(context: ApigatewayContext) {
  async function listAccessAssociations(): Promise<AccessAssociation[]> {
    const associations: AccessAssociation[] = [];
    let position: string | undefined;
    do {
      const page = await context
        .rest()
        .send(new GetDomainNameAccessAssociationsCommand({ resourceOwner: 'SELF', position }));
      associations.push(...(page.items ?? []).map(toAccessAssociation));
      position = page.position;
    } while (position);
    return associations.sort((left, right) => left.arn.localeCompare(right.arn));
  }

  async function createAccessAssociation(input: {
    domainNameArn: string;
    vpcEndpointId: string;
  }): Promise<AccessAssociation> {
    return toAccessAssociation(
      await context.rest().send(
        new CreateDomainNameAccessAssociationCommand({
          domainNameArn: input.domainNameArn,
          accessAssociationSourceType: 'VPCE',
          accessAssociationSource: input.vpcEndpointId,
        }),
      ),
    );
  }

  async function deleteAccessAssociation(arn: string): Promise<void> {
    await context
      .rest()
      .send(new DeleteDomainNameAccessAssociationCommand({ domainNameAccessAssociationArn: arn }));
  }

  /** Private APIs and domain names are reached through interface endpoints of execute-api. */
  async function listExecuteApiEndpoints(): Promise<ExecuteApiEndpoint[]> {
    const endpoints: ExecuteApiEndpoint[] = [];
    let nextToken: string | undefined;
    do {
      const page = await context.ec2().send(
        new DescribeVpcEndpointsCommand({
          Filters: [
            { Name: 'service-name', Values: [`com.amazonaws.${context.region}.execute-api`] },
          ],
          NextToken: nextToken,
        }),
      );
      for (const endpoint of page.VpcEndpoints ?? []) {
        endpoints.push({
          id: endpoint.VpcEndpointId ?? '',
          vpcId: endpoint.VpcId ?? null,
          state: endpoint.State ?? null,
        });
      }
      nextToken = page.NextToken;
    } while (nextToken);
    return endpoints;
  }

  return {
    listAccessAssociations,
    createAccessAssociation,
    deleteAccessAssociation,
    listExecuteApiEndpoints,
  };
}

export type AccessAssociationsService = ReturnType<typeof createAccessAssociationsService>;
