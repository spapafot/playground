import { useQuery, type UseQueryResult } from '@tanstack/react-query';

import type { ApiError } from '../../../api/client';
import { useIamMutation } from '../iam-queries';
import {
  type ConsoleAccessInput,
  type CredentialService,
  type CredentialStatus,
  type LoginProfile,
  type MfaCodes,
  type MfaDevice,
  type NewServiceCredential,
  type ServiceCredential,
  type SigningCertificate,
  type SshPublicKeySummary,
  userCredentialsApi,
  type VirtualMfaDeviceSetup,
} from './user-credentials-api';

export const userCredentialQueryKeys = {
  loginProfile: (userName: string) => ['iam', 'users', userName, 'login-profile'] as const,
  mfaDevices: (userName: string) => ['iam', 'users', userName, 'mfa-devices'] as const,
  sshPublicKeys: (userName: string) => ['iam', 'users', userName, 'ssh-public-keys'] as const,
  serviceCredentials: (userName: string, serviceName: CredentialService) =>
    ['iam', 'users', userName, 'service-credentials', serviceName] as const,
  signingCertificates: (userName: string) =>
    ['iam', 'users', userName, 'signing-certificates'] as const,
};

export function useLoginProfile(userName: string): UseQueryResult<LoginProfile | null, ApiError> {
  return useQuery<LoginProfile | null, ApiError>({
    queryKey: userCredentialQueryKeys.loginProfile(userName),
    queryFn: () => userCredentialsApi.getLoginProfile(userName),
  });
}

export function useSetConsoleAccess(userName: string) {
  return useIamMutation<string | null, ConsoleAccessInput>((input) =>
    userCredentialsApi.setConsoleAccess(userName, input),
  );
}

export function useDisableConsoleAccess(userName: string) {
  return useIamMutation<void, void>(() => userCredentialsApi.disableConsoleAccess(userName));
}

export function useMfaDevices(userName: string): UseQueryResult<MfaDevice[], ApiError> {
  return useQuery<MfaDevice[], ApiError>({
    queryKey: userCredentialQueryKeys.mfaDevices(userName),
    queryFn: () => userCredentialsApi.listMfaDevices(userName),
  });
}

export function useCreateVirtualMfaDevice() {
  return useIamMutation<VirtualMfaDeviceSetup, string>(userCredentialsApi.createVirtualMfaDevice);
}

export function useEnableMfaDevice(userName: string) {
  return useIamMutation<void, MfaCodes>((codes) =>
    userCredentialsApi.enableMfaDevice(userName, codes),
  );
}

export function useResyncMfaDevice(userName: string) {
  return useIamMutation<void, MfaCodes>((codes) =>
    userCredentialsApi.resyncMfaDevice(userName, codes),
  );
}

export function useRemoveMfaDevice(userName: string) {
  return useIamMutation<void, string>((serialNumber) =>
    userCredentialsApi.removeMfaDevice(userName, serialNumber),
  );
}

export function useSshPublicKeys(
  userName: string,
): UseQueryResult<SshPublicKeySummary[], ApiError> {
  return useQuery<SshPublicKeySummary[], ApiError>({
    queryKey: userCredentialQueryKeys.sshPublicKeys(userName),
    queryFn: () => userCredentialsApi.listSshPublicKeys(userName),
  });
}

export function useUploadSshPublicKey(userName: string) {
  return useIamMutation<SshPublicKeySummary, string>((body) =>
    userCredentialsApi.uploadSshPublicKey(userName, body),
  );
}

export function useServiceCredentials(
  userName: string,
  serviceName: CredentialService,
): UseQueryResult<ServiceCredential[], ApiError> {
  return useQuery<ServiceCredential[], ApiError>({
    queryKey: userCredentialQueryKeys.serviceCredentials(userName, serviceName),
    queryFn: () => userCredentialsApi.listServiceCredentials(userName, serviceName),
  });
}

export function useCreateServiceCredential(userName: string, serviceName: CredentialService) {
  return useIamMutation<NewServiceCredential, number | undefined>((credentialAgeDays) =>
    userCredentialsApi.createServiceCredential(userName, serviceName, credentialAgeDays),
  );
}

export function useResetServiceCredential(userName: string) {
  return useIamMutation<NewServiceCredential, string>((credentialId) =>
    userCredentialsApi.resetServiceCredential(userName, credentialId),
  );
}

export function useSigningCertificates(
  userName: string,
): UseQueryResult<SigningCertificate[], ApiError> {
  return useQuery<SigningCertificate[], ApiError>({
    queryKey: userCredentialQueryKeys.signingCertificates(userName),
    queryFn: () => userCredentialsApi.listSigningCertificates(userName),
  });
}

export function useUploadSigningCertificate(userName: string) {
  return useIamMutation<SigningCertificate, string>((body) =>
    userCredentialsApi.uploadSigningCertificate(userName, body),
  );
}

/** Activate, Deactivate and Delete of one SSH key, service credential or certificate. */
export interface CredentialActions {
  setStatus: (id: string, status: CredentialStatus) => Promise<void>;
  remove: (id: string) => Promise<void>;
}

export function useCredentialStatusMutation(actions: CredentialActions) {
  return useIamMutation<void, { id: string; status: CredentialStatus }>(({ id, status }) =>
    actions.setStatus(id, status),
  );
}

export function useCredentialDeleteMutation(actions: CredentialActions) {
  return useIamMutation<void, string>((id) => actions.remove(id));
}

export function sshKeyActions(userName: string): CredentialActions {
  return {
    setStatus: (id, status) => userCredentialsApi.setSshPublicKeyStatus(userName, id, status),
    remove: (id) => userCredentialsApi.deleteSshPublicKey(userName, id),
  };
}

export function serviceCredentialActions(userName: string): CredentialActions {
  return {
    setStatus: (id, status) => userCredentialsApi.setServiceCredentialStatus(userName, id, status),
    remove: (id) => userCredentialsApi.deleteServiceCredential(userName, id),
  };
}

export function signingCertificateActions(userName: string): CredentialActions {
  return {
    setStatus: (id, status) => userCredentialsApi.setSigningCertificateStatus(userName, id, status),
    remove: (id) => userCredentialsApi.deleteSigningCertificate(userName, id),
  };
}
