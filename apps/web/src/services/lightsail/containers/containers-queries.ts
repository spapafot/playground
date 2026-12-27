import { useQuery, type UseMutationResult, type UseQueryResult } from '@tanstack/react-query';

import type { ApiError } from '../../../api/client';
import { lightsailQueryKeys, pollWhile, useLightsailMutation } from '../lightsail-queries';
import { containersApi } from './containers-api';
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

const TRANSITIONAL_SERVICE_STATES = new Set(['PENDING', 'DEPLOYING', 'UPDATING', 'DELETING']);
const ACTIVATING_DEPLOYMENT_STATE = 'ACTIVATING';

// The deployments sit under the service's own key, so invalidating the services refreshes them
export const containersQueryKeys = {
  deployments: (name: string) =>
    [...lightsailQueryKeys.containerService(name), 'deployments'] as const,
};

/** True while a service is being created, deployed or updated, so pages poll until it settles. */
export function isContainerServiceTransitional(state: string): boolean {
  return TRANSITIONAL_SERVICE_STATES.has(state);
}

export function useContainerServices(): UseQueryResult<ContainerServiceSummary[], ApiError> {
  return useQuery<ContainerServiceSummary[], ApiError>({
    queryKey: lightsailQueryKeys.containerServices,
    queryFn: containersApi.listContainerServices,
    refetchInterval: pollWhile((services: ContainerServiceSummary[]) =>
      services.some((service) => isContainerServiceTransitional(service.state)),
    ),
  });
}

/** Pass enabled false while the service is being deleted, so its page does not refetch a 404. */
export function useContainerService(
  name: string,
  enabled = true,
): UseQueryResult<ContainerServiceDetail, ApiError> {
  return useQuery<ContainerServiceDetail, ApiError>({
    queryKey: lightsailQueryKeys.containerService(name),
    queryFn: () => containersApi.getContainerService(name),
    enabled,
    refetchInterval: pollWhile((service: ContainerServiceDetail) =>
      isContainerServiceTransitional(service.state),
    ),
  });
}

/** Polls while a version is ACTIVATING, so the table shows it turn ACTIVE. */
export function useContainerDeployments(
  name: string,
): UseQueryResult<ContainerDeployment[], ApiError> {
  return useQuery<ContainerDeployment[], ApiError>({
    queryKey: containersQueryKeys.deployments(name),
    queryFn: () => containersApi.listDeployments(name),
    refetchInterval: pollWhile((deployments: ContainerDeployment[]) =>
      deployments.some((deployment) => deployment.state === ACTIVATING_DEPLOYMENT_STATE),
    ),
  });
}

export function useCreateContainerService(): UseMutationResult<
  ContainerServiceDetail,
  ApiError,
  CreateContainerServiceInput
> {
  return useLightsailMutation(
    containersApi.createContainerService,
    [lightsailQueryKeys.containerServices],
    { changesCount: true },
  );
}

export function useUpdateContainerService(): UseMutationResult<
  void,
  ApiError,
  { name: string; update: UpdateContainerServiceInput }
> {
  return useLightsailMutation(containersApi.updateContainerService, [
    lightsailQueryKeys.containerServices,
  ]);
}

function useCustomDomainsMutation<Variables>(
  change: (variables: Variables) => Promise<void>,
): UseMutationResult<void, ApiError, Variables> {
  // The certificates count the resources that use them
  return useLightsailMutation(change, [
    lightsailQueryKeys.containerServices,
    lightsailQueryKeys.certificates,
  ]);
}

export function useAttachServiceCertificate(
  serviceName: string,
): UseMutationResult<void, ApiError, string> {
  return useCustomDomainsMutation((certificateName: string) =>
    containersApi.attachCertificate(serviceName, certificateName),
  );
}

export function useDetachServiceCertificate(
  serviceName: string,
): UseMutationResult<void, ApiError, ContainerServiceDomains> {
  return useCustomDomainsMutation((domains: ContainerServiceDomains) =>
    containersApi.detachCertificate(serviceName, domains),
  );
}

export function useAddServiceDomain(
  serviceName: string,
): UseMutationResult<void, ApiError, DomainAssignment> {
  return useCustomDomainsMutation((assignment: DomainAssignment) =>
    containersApi.addDomain(serviceName, assignment),
  );
}

export function useRemoveServiceDomain(
  serviceName: string,
): UseMutationResult<void, ApiError, DomainAssignment> {
  return useCustomDomainsMutation((assignment: DomainAssignment) =>
    containersApi.removeDomain(serviceName, assignment),
  );
}

export function useDeleteContainerService(): UseMutationResult<void, ApiError, string> {
  return useLightsailMutation(
    containersApi.deleteContainerService,
    [lightsailQueryKeys.containerServices],
    { changesCount: true },
  );
}

export function useCreateDeployment(): UseMutationResult<
  ContainerServiceDetail,
  ApiError,
  { name: string; deployment: CreateDeploymentInput }
> {
  return useLightsailMutation(containersApi.createDeployment, [
    lightsailQueryKeys.containerServices,
  ]);
}
