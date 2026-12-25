import { request } from '../../../api/client';
import { resourceApiPath } from '../lightsail-api';
import type {
  ContainerDeployment,
  ContainerServiceDetail,
  ContainerServiceSummary,
  CreateContainerServiceInput,
  CreateDeploymentInput,
  UpdateContainerServiceInput,
} from './containers-types';

const BASE = '/lightsail';

function servicePath(name: string, suffix = ''): string {
  return `${resourceApiPath('container-services', name)}${suffix}`;
}

/** Container services and their deployments. */
export const containersApi = {
  listContainerServices: async (): Promise<ContainerServiceSummary[]> =>
    (await request<{ containerServices: ContainerServiceSummary[] }>(`${BASE}/container-services`))
      .containerServices,
  getContainerService: async (name: string): Promise<ContainerServiceDetail> =>
    (await request<{ containerService: ContainerServiceDetail }>(servicePath(name)))
      .containerService,
  createContainerService: async (
    input: CreateContainerServiceInput,
  ): Promise<ContainerServiceDetail> =>
    (
      await request<{ containerService: ContainerServiceDetail }>(`${BASE}/container-services`, {
        method: 'POST',
        body: input,
      })
    ).containerService,
  updateContainerService: async ({
    name,
    update,
  }: {
    name: string;
    update: UpdateContainerServiceInput;
  }): Promise<void> => {
    await request<void>(servicePath(name), { method: 'PATCH', body: update });
  },
  deleteContainerService: async (name: string): Promise<void> => {
    await request<void>(servicePath(name), { method: 'DELETE' });
  },
  listDeployments: async (name: string): Promise<ContainerDeployment[]> =>
    (await request<{ deployments: ContainerDeployment[] }>(servicePath(name, '/deployments')))
      .deployments,
  /** Answers the service, whose nextDeployment is the new version. */
  createDeployment: async ({
    name,
    deployment,
  }: {
    name: string;
    deployment: CreateDeploymentInput;
  }): Promise<ContainerServiceDetail> =>
    (
      await request<{ containerService: ContainerServiceDetail }>(
        servicePath(name, '/deployments'),
        { method: 'POST', body: deployment },
      )
    ).containerService,
};
