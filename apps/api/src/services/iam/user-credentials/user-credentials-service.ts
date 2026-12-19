import {
  CreateServiceSpecificCredentialCommand,
  CreateVirtualMFADeviceCommand,
  DeactivateMFADeviceCommand,
  DeleteServiceSpecificCredentialCommand,
  DeleteSigningCertificateCommand,
  DeleteSSHPublicKeyCommand,
  DeleteVirtualMFADeviceCommand,
  EnableMFADeviceCommand,
  GetSSHPublicKeyCommand,
  ListServiceSpecificCredentialsCommand,
  paginateListMFADevices,
  paginateListSigningCertificates,
  paginateListSSHPublicKeys,
  ResetServiceSpecificCredentialCommand,
  ResyncMFADeviceCommand,
  type ServiceSpecificCredential,
  type ServiceSpecificCredentialMetadata,
  type StatusType,
  UpdateServiceSpecificCredentialCommand,
  UpdateSigningCertificateCommand,
  UpdateSSHPublicKeyCommand,
  UploadSigningCertificateCommand,
  UploadSSHPublicKeyCommand,
} from '@aws-sdk/client-iam';
import { expectEntity } from '../iam-common.js';
import { collect } from '../principal-policies.js';
import type { UserCredentialSummary } from '../iam-mappers.js';
import {
  disableConsoleAccess,
  findLoginProfile,
  type IamClients,
} from './console-access-service.js';

const VIRTUAL_MFA_ARN_PART = ':mfa/';

/** The services IAM issues service-specific credentials for, as the console groups them. */
export const CREDENTIAL_SERVICES = [
  'codecommit.amazonaws.com',
  'cassandra.amazonaws.com',
  'bedrock.amazonaws.com',
] as const;
export type CredentialService = (typeof CREDENTIAL_SERVICES)[number];
export type CredentialStatus = 'Active' | 'Inactive';

export interface MfaDevice {
  serialNumber: string;
  /** The name of a virtual device, or the serial number of another device. */
  deviceName: string;
  type: 'Virtual' | 'Other';
  enableDate: string | null;
}

/** A virtual device that is not assigned yet; IAM shows its secret only now. */
export interface VirtualMfaDeviceSetup {
  serialNumber: string;
  secretKey: string;
  /** The QR code as a base64 PNG. */
  qrCodePng: string;
}

export interface SshPublicKeySummary {
  sshPublicKeyId: string;
  status: string;
  uploadDate: string | null;
}

export interface SshPublicKeyDetail extends SshPublicKeySummary {
  fingerprint: string;
  body: string;
}

export interface ServiceCredential {
  serviceSpecificCredentialId: string;
  serviceName: string;
  /** The user name of HTTPS Git and Keyspaces credentials, or the alias of an API key. */
  serviceUserName: string;
  status: string;
  createDate: string | null;
  /** API keys only: null when the key never expires. */
  expirationDate: string | null;
}

export interface NewServiceCredential extends ServiceCredential {
  /** The password or API key, which IAM shows only when it is created or reset. */
  secret: string;
}

export interface SigningCertificate {
  certificateId: string;
  status: string;
  uploadDate: string | null;
}

function isoDate(date: Date | undefined): string | null {
  return date?.toISOString() ?? null;
}

function toServiceCredential(
  credential: ServiceSpecificCredential | ServiceSpecificCredentialMetadata,
): ServiceCredential {
  return {
    serviceSpecificCredentialId: credential.ServiceSpecificCredentialId ?? '',
    serviceName: credential.ServiceName ?? '',
    serviceUserName: credential.ServiceUserName ?? credential.ServiceCredentialAlias ?? '',
    status: credential.Status ?? '',
    createDate: isoDate(credential.CreateDate),
    expirationDate: isoDate(credential.ExpirationDate),
  };
}

function toNewServiceCredential(
  credential: ServiceSpecificCredential | undefined,
): NewServiceCredential {
  const created = expectEntity(credential, 'ServiceSpecificCredential');
  return {
    ...toServiceCredential(created),
    secret: created.ServicePassword ?? created.ServiceCredentialSecret ?? '',
  };
}

// MFA devices

export async function listMfaDevices(context: IamClients, userName: string): Promise<MfaDevice[]> {
  const devices = await collect(
    paginateListMFADevices({ client: context.iam() }, { UserName: userName }),
    (page) => page.MFADevices,
  );
  return devices.map((device) => {
    const serialNumber = device.SerialNumber ?? '';
    const nameStart = serialNumber.indexOf(VIRTUAL_MFA_ARN_PART);
    const isVirtual = nameStart >= 0;
    return {
      serialNumber,
      deviceName: isVirtual
        ? serialNumber.slice(nameStart + VIRTUAL_MFA_ARN_PART.length)
        : serialNumber,
      type: isVirtual ? 'Virtual' : 'Other',
      enableDate: isoDate(device.EnableDate),
    };
  });
}

export async function createVirtualMfaDevice(
  context: IamClients,
  deviceName: string,
): Promise<VirtualMfaDeviceSetup> {
  const response = await context
    .iam()
    .send(new CreateVirtualMFADeviceCommand({ VirtualMFADeviceName: deviceName }));
  const device = expectEntity(response.VirtualMFADevice, 'VirtualMFADevice');
  return {
    serialNumber: device.SerialNumber ?? '',
    secretKey: Buffer.from(device.Base32StringSeed ?? new Uint8Array()).toString('utf8'),
    qrCodePng: Buffer.from(device.QRCodePNG ?? new Uint8Array()).toString('base64'),
  };
}

/** For a device whose setup was abandoned before it was assigned. */
export async function deleteVirtualMfaDevice(
  context: IamClients,
  serialNumber: string,
): Promise<void> {
  await context.iam().send(new DeleteVirtualMFADeviceCommand({ SerialNumber: serialNumber }));
}

export interface MfaCodes {
  serialNumber: string;
  authenticationCode1: string;
  authenticationCode2: string;
}

export async function enableMfaDevice(
  context: IamClients,
  userName: string,
  codes: MfaCodes,
): Promise<void> {
  await context.iam().send(
    new EnableMFADeviceCommand({
      UserName: userName,
      SerialNumber: codes.serialNumber,
      AuthenticationCode1: codes.authenticationCode1,
      AuthenticationCode2: codes.authenticationCode2,
    }),
  );
}

export async function resyncMfaDevice(
  context: IamClients,
  userName: string,
  codes: MfaCodes,
): Promise<void> {
  await context.iam().send(
    new ResyncMFADeviceCommand({
      UserName: userName,
      SerialNumber: codes.serialNumber,
      AuthenticationCode1: codes.authenticationCode1,
      AuthenticationCode2: codes.authenticationCode2,
    }),
  );
}

/** Like the console's Remove: deactivates the device, then deletes it when it is virtual. */
export async function removeMfaDevice(
  context: IamClients,
  userName: string,
  serialNumber: string,
): Promise<void> {
  await context
    .iam()
    .send(new DeactivateMFADeviceCommand({ UserName: userName, SerialNumber: serialNumber }));
  if (serialNumber.includes(VIRTUAL_MFA_ARN_PART)) {
    await deleteVirtualMfaDevice(context, serialNumber);
  }
}

// SSH public keys for AWS CodeCommit

export async function listSshPublicKeys(
  context: IamClients,
  userName: string,
): Promise<SshPublicKeySummary[]> {
  const keys = await collect(
    paginateListSSHPublicKeys({ client: context.iam() }, { UserName: userName }),
    (page) => page.SSHPublicKeys,
  );
  return keys.map((key) => ({
    sshPublicKeyId: key.SSHPublicKeyId ?? '',
    status: key.Status ?? '',
    uploadDate: isoDate(key.UploadDate),
  }));
}

export async function getSshPublicKey(
  context: IamClients,
  userName: string,
  sshPublicKeyId: string,
): Promise<SshPublicKeyDetail> {
  const response = await context.iam().send(
    new GetSSHPublicKeyCommand({
      UserName: userName,
      SSHPublicKeyId: sshPublicKeyId,
      Encoding: 'SSH',
    }),
  );
  const key = expectEntity(response.SSHPublicKey, 'SSHPublicKey');
  return {
    sshPublicKeyId: key.SSHPublicKeyId ?? '',
    status: key.Status ?? '',
    uploadDate: isoDate(key.UploadDate),
    fingerprint: key.Fingerprint ?? '',
    body: key.SSHPublicKeyBody ?? '',
  };
}

export async function uploadSshPublicKey(
  context: IamClients,
  userName: string,
  body: string,
): Promise<SshPublicKeySummary> {
  const response = await context
    .iam()
    .send(new UploadSSHPublicKeyCommand({ UserName: userName, SSHPublicKeyBody: body }));
  const key = expectEntity(response.SSHPublicKey, 'SSHPublicKey');
  return {
    sshPublicKeyId: key.SSHPublicKeyId ?? '',
    status: key.Status ?? '',
    uploadDate: isoDate(key.UploadDate),
  };
}

export async function setSshPublicKeyStatus(
  context: IamClients,
  userName: string,
  sshPublicKeyId: string,
  status: CredentialStatus,
): Promise<void> {
  await context.iam().send(
    new UpdateSSHPublicKeyCommand({
      UserName: userName,
      SSHPublicKeyId: sshPublicKeyId,
      Status: status as StatusType,
    }),
  );
}

export async function deleteSshPublicKey(
  context: IamClients,
  userName: string,
  sshPublicKeyId: string,
): Promise<void> {
  await context
    .iam()
    .send(new DeleteSSHPublicKeyCommand({ UserName: userName, SSHPublicKeyId: sshPublicKeyId }));
}

// Service-specific credentials: HTTPS Git, Amazon Keyspaces and API keys

export async function listServiceCredentials(
  context: IamClients,
  userName: string,
  serviceName: CredentialService,
): Promise<ServiceCredential[]> {
  const response = await context
    .iam()
    .send(
      new ListServiceSpecificCredentialsCommand({ UserName: userName, ServiceName: serviceName }),
    );
  return (response.ServiceSpecificCredentials ?? []).map(toServiceCredential);
}

export async function createServiceCredential(
  context: IamClients,
  userName: string,
  serviceName: CredentialService,
  credentialAgeDays?: number,
): Promise<NewServiceCredential> {
  const response = await context.iam().send(
    new CreateServiceSpecificCredentialCommand({
      UserName: userName,
      ServiceName: serviceName,
      CredentialAgeDays: credentialAgeDays,
    }),
  );
  return toNewServiceCredential(response.ServiceSpecificCredential);
}

export async function resetServiceCredential(
  context: IamClients,
  userName: string,
  credentialId: string,
): Promise<NewServiceCredential> {
  const response = await context.iam().send(
    new ResetServiceSpecificCredentialCommand({
      UserName: userName,
      ServiceSpecificCredentialId: credentialId,
    }),
  );
  return toNewServiceCredential(response.ServiceSpecificCredential);
}

export async function setServiceCredentialStatus(
  context: IamClients,
  userName: string,
  credentialId: string,
  status: CredentialStatus,
): Promise<void> {
  await context.iam().send(
    new UpdateServiceSpecificCredentialCommand({
      UserName: userName,
      ServiceSpecificCredentialId: credentialId,
      Status: status as StatusType,
    }),
  );
}

export async function deleteServiceCredential(
  context: IamClients,
  userName: string,
  credentialId: string,
): Promise<void> {
  await context.iam().send(
    new DeleteServiceSpecificCredentialCommand({
      UserName: userName,
      ServiceSpecificCredentialId: credentialId,
    }),
  );
}

// X.509 signing certificates

export async function listSigningCertificates(
  context: IamClients,
  userName: string,
): Promise<SigningCertificate[]> {
  const certificates = await collect(
    paginateListSigningCertificates({ client: context.iam() }, { UserName: userName }),
    (page) => page.Certificates,
  );
  return certificates.map((certificate) => ({
    certificateId: certificate.CertificateId ?? '',
    status: certificate.Status ?? '',
    uploadDate: isoDate(certificate.UploadDate),
  }));
}

export async function uploadSigningCertificate(
  context: IamClients,
  userName: string,
  body: string,
): Promise<SigningCertificate> {
  const response = await context
    .iam()
    .send(new UploadSigningCertificateCommand({ UserName: userName, CertificateBody: body }));
  const certificate = expectEntity(response.Certificate, 'Certificate');
  return {
    certificateId: certificate.CertificateId ?? '',
    status: certificate.Status ?? '',
    uploadDate: isoDate(certificate.UploadDate),
  };
}

export async function setSigningCertificateStatus(
  context: IamClients,
  userName: string,
  certificateId: string,
  status: CredentialStatus,
): Promise<void> {
  await context.iam().send(
    new UpdateSigningCertificateCommand({
      UserName: userName,
      CertificateId: certificateId,
      Status: status as StatusType,
    }),
  );
}

export async function deleteSigningCertificate(
  context: IamClients,
  userName: string,
  certificateId: string,
): Promise<void> {
  await context
    .iam()
    .send(
      new DeleteSigningCertificateCommand({ UserName: userName, CertificateId: certificateId }),
    );
}

/** What the Users list shows of a user's console password, MFA devices and certificates. */
export async function summarizeUserCredentials(
  context: IamClients,
  userName: string,
): Promise<UserCredentialSummary> {
  const [loginProfile, mfaDevices, certificates] = await Promise.all([
    findLoginProfile(context, userName),
    listMfaDevices(context, userName),
    listSigningCertificates(context, userName),
  ]);
  return {
    consoleAccess: loginProfile !== null,
    mfaDeviceTypes: mfaDevices.map((device) => device.type),
    signingCertificateStatuses: certificates.map((certificate) => certificate.status),
  };
}

/**
 * Removes every credential except access keys before the user is deleted, as the console does.
 * IAM refuses DeleteUser while signing certificates exist, and the emulator leaves an assigned
 * MFA device behind as "in use" forever if the user goes first.
 */
export async function removeUserCredentials(context: IamClients, userName: string): Promise<void> {
  await disableConsoleAccess(context, userName);
  for (const device of await listMfaDevices(context, userName)) {
    await removeMfaDevice(context, userName, device.serialNumber);
  }
  for (const key of await listSshPublicKeys(context, userName)) {
    await deleteSshPublicKey(context, userName, key.sshPublicKeyId);
  }
  for (const serviceName of CREDENTIAL_SERVICES) {
    for (const credential of await listServiceCredentials(context, userName, serviceName)) {
      await deleteServiceCredential(context, userName, credential.serviceSpecificCredentialId);
    }
  }
  for (const certificate of await listSigningCertificates(context, userName)) {
    await deleteSigningCertificate(context, userName, certificate.certificateId);
  }
}
