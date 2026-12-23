import { useState } from 'react';

import type { ServiceConnectSettings, TaskDefinitionContainer } from '../clusters/clusters-types';
import {
  fromServiceConnect,
  hasServiceConnectErrors,
  NO_SERVICE_CONNECT_ERRORS,
  resolveServiceConnect,
  toNamedPorts,
  toServiceConnectInput,
  validateServiceConnect,
  type NamedPort,
  type ServiceConnectErrors,
  type ServiceConnectInput,
  type ServiceConnectValues,
  type StoredServiceConnect,
} from './service-connect-model';

export interface ServiceConnectForm {
  values: ServiceConnectValues;
  change: (changes: Partial<ServiceConnectValues>) => void;
  ports: NamedPort[];
  /** The errors to show: none until the first submit. */
  errors: (hasSubmitted: boolean) => ServiceConnectErrors;
  isValid: () => boolean;
  toInput: () => ServiceConnectInput | undefined;
  /** For an update: null turns it off, undefined changes nothing. */
  toChange: () => ServiceConnectInput | null | undefined;
}

interface ServiceConnectFormSource {
  containers: readonly TaskDefinitionContainer[];
  /** The cluster's default namespace, chosen until the user picks another. */
  defaultNamespace: string | null;
  /** What an update starts with. */
  current?: ServiceConnectSettings | null;
}

export function useServiceConnectForm({
  containers,
  defaultNamespace,
  current = null,
}: ServiceConnectFormSource): ServiceConnectForm {
  const [initial] = useState<StoredServiceConnect>(() => fromServiceConnect(current));
  const [stored, setStored] = useState<StoredServiceConnect>(initial);
  const ports = toNamedPorts(containers);
  const source = { defaultNamespace, ports };
  const values = resolveServiceConnect(stored, source);

  function toChange(): ServiceConnectInput | null | undefined {
    const input = toServiceConnectInput(values);
    const before = toServiceConnectInput(resolveServiceConnect(initial, source));
    // Sending the same settings again would start a deployment for nothing
    if (JSON.stringify(input) === JSON.stringify(before)) return undefined;
    return input ?? null;
  }

  return {
    values,
    change: (changes) => setStored((previous) => ({ ...previous, ...changes })),
    ports,
    errors: (hasSubmitted) =>
      hasSubmitted ? validateServiceConnect(values, ports) : NO_SERVICE_CONNECT_ERRORS,
    isValid: () => !hasServiceConnectErrors(validateServiceConnect(values, ports)),
    toInput: () => toServiceConnectInput(values),
    toChange,
  };
}
