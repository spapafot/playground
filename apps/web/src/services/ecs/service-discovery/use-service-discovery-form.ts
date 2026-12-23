import { useState } from 'react';

import { useNamespaces } from '../cloud-map/cloud-map-queries';
import type { ServiceDiscoverySettings, TaskDefinitionContainer } from '../clusters/clusters-types';
import {
  fromServiceDiscovery,
  hasServiceDiscoveryErrors,
  needsContainerPort,
  resolveServiceDiscovery,
  toContainerPorts,
  toServiceDiscoveryInput,
  validateServiceDiscovery,
  type ServiceDiscoveryErrors,
  type ServiceDiscoveryInput,
  type ServiceDiscoverySource,
  type ServiceDiscoveryValues,
  type StoredServiceDiscovery,
} from './service-discovery-model';
import { useDiscoveryServices } from './service-discovery-queries';

export interface ServiceDiscoveryForm {
  values: ServiceDiscoveryValues;
  change: (changes: Partial<ServiceDiscoveryValues>) => void;
  discoveryServices: ReturnType<typeof useDiscoveryServices>;
  containerPorts: readonly string[];
  needsContainerPort: boolean;
  /** The errors to show: none until the first submit. */
  errors: (hasSubmitted: boolean) => ServiceDiscoveryErrors;
  isValid: () => boolean;
  toInput: () => ServiceDiscoveryInput | undefined;
  /** For an update: null takes the service out of its registry, undefined changes nothing. */
  toChange: () => ServiceDiscoveryInput | null | undefined;
}

interface ServiceDiscoveryFormSource {
  containers: readonly TaskDefinitionContainer[];
  /** The name the tasks get until the user types another. */
  serviceName: string;
  vpcId: string | null;
  /** What an update starts with. */
  current?: ServiceDiscoverySettings | null;
}

export function useServiceDiscoveryForm({
  containers,
  serviceName,
  vpcId,
  current = null,
}: ServiceDiscoveryFormSource): ServiceDiscoveryForm {
  const [initial] = useState<StoredServiceDiscovery>(() => fromServiceDiscovery(current));
  const [stored, setStored] = useState<StoredServiceDiscovery>(initial);
  const namespaces = useNamespaces();
  const discoveryServices = useDiscoveryServices();
  const source: ServiceDiscoverySource = {
    serviceName,
    vpcId,
    containerPorts: toContainerPorts(containers),
    namespaces: namespaces.data ?? [],
    discoveryServices: discoveryServices.data ?? [],
  };
  const values = resolveServiceDiscovery(stored, source);
  // Settings nobody touched are not sent, so they must not stop an update: their Cloud Map service
  // can be gone, or still loading
  const isUnchanged = JSON.stringify(stored) === JSON.stringify(initial);
  const currentErrors = isUnchanged ? {} : validateServiceDiscovery(values, source);

  return {
    values,
    change: (changes) => setStored((previous) => ({ ...previous, ...changes })),
    discoveryServices,
    containerPorts: source.containerPorts,
    needsContainerPort: needsContainerPort(values, source.discoveryServices),
    errors: (hasSubmitted) => (hasSubmitted ? currentErrors : {}),
    isValid: () => !hasServiceDiscoveryErrors(currentErrors),
    toInput: () => toServiceDiscoveryInput(values, source),
    toChange: () => (isUnchanged ? undefined : (toServiceDiscoveryInput(values, source) ?? null)),
  };
}
