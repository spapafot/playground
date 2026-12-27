import { request } from '../../../api/client';
import { resourceApiPath } from '../lightsail-api';
import type {
  ContainerDeployment,
  ContainerServiceDetail,
  ContainerServiceDomains,
  ContainerServiceSummary,
  CreateContainerServiceInput,
  CreateDeploymentInput,
  DomainAssignment,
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
  attachCertificate: async (name: string, certificateName: string): Promise<void> => {
    await request<void>(servicePath(name, '/certificates'), {
      method: 'POST',
      body: { certificateName },
    });
  },
  /** `loaded` holds the domains that the dialog named; they go with the certificate. */
  detachCertificate: async (
    name: string,
    { certificateName, domainNames }: ContainerServiceDomains,
  ): Promise<void> => {
    const path = `/certificates/${encodeURIComponent(certificateName)}/detach`;
    await request<void>(servicePath(name, path), {
      method: 'POST',
      body: { loaded: domainNames },
    });
  },
  addDomain: async (name: string, assignment: DomainAssignment): Promise<void> => {
    await request<void>(servicePath(name, '/domains'), { method: 'POST', body: assignment });
  },
  removeDomain: async (
    name: string,
    { certificateName, domainName }: DomainAssignment,
  ): Promise<void> => {
    const certificatePath = `/certificates/${encodeURIComponent(certificateName)}`;
    await request<void>(
      servicePath(name, `${certificatePath}/domains/${encodeURIComponent(domainName)}`),
      { method: 'DELETE' },
    );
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
