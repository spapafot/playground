import Box from '@cloudscape-design/components/box';
import FormField from '@cloudscape-design/components/form-field';
import Modal from '@cloudscape-design/components/modal';
import Select from '@cloudscape-design/components/select';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';

import { certificateError, sshPublicKeyError } from '../../../components/pem';
import { CopyableValue } from '../../../components/CopyableValue';
import { LoadingState } from '../../../components/LoadingState';
import { dialogFailure } from '../../../components/dialog-failure';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { ConfirmModal } from '../components/ConfirmModal';
import { formatDateWithAge } from '../iam-format';
import { CredentialTable, StatusCell } from './CredentialTable';
import { NewCredentialModal } from './NewCredentialModal';
import { UploadTextModal } from './UploadTextModal';
import {
  type CredentialService,
  type NewServiceCredential,
  type ServiceCredential,
  type SigningCertificate,
  type SshPublicKeySummary,
  userCredentialsApi,
} from './user-credentials-api';
import {
  serviceCredentialActions,
  signingCertificateActions,
  sshKeyActions,
  useCreateServiceCredential,
  useResetServiceCredential,
  useServiceCredentials,
  useSigningCertificates,
  useSshPublicKeys,
  userCredentialQueryKeys,
  useUploadSigningCertificate,
  useUploadSshPublicKey,
} from './user-credentials-queries';

const MAX_SSH_KEYS = 5;
const MAX_SERVICE_CREDENTIALS = 2;
const MAX_SIGNING_CERTIFICATES = 2;
const SHOW_KEY_ID = 'show';
const RESET_ID = 'reset';
const NEVER_EXPIRES = 'never';
const DEFAULT_API_KEY_AGE_DAYS = '30';
const API_KEY_EXPIRY_OPTIONS = [
  { value: '1', label: '1 day' },
  { value: '5', label: '5 days' },
  { value: '30', label: '30 days' },
  { value: '90', label: '90 days' },
  { value: '365', label: '365 days' },
  { value: NEVER_EXPIRES, label: 'Never expires' },
];

interface UserProps {
  userName: string;
}

function ShowSshKeyModal({
  userName,
  keyId,
  onDismiss,
}: UserProps & { keyId: string; onDismiss: () => void }) {
  const { data: key, isPending } = useQuery({
    queryKey: [...userCredentialQueryKeys.sshPublicKeys(userName), keyId],
    queryFn: () => userCredentialsApi.getSshPublicKey(userName, keyId),
  });
  return (
    <Modal
      visible
      header={`SSH public key ${keyId}`}
      closeAriaLabel="Close dialog"
      onDismiss={onDismiss}
    >
      {isPending || !key ? (
        <LoadingState text="Loading SSH public key" />
      ) : (
        <Box variant="code">
          <CopyableValue label="SSH public key" value={key.body} />
        </Box>
      )}
    </Modal>
  );
}

export function SshPublicKeysTable({ userName }: UserProps) {
  const { data, error, isPending, refetch } = useSshPublicKeys(userName);
  const uploadKey = useUploadSshPublicKey(userName);
  const [isUploadOpen, setIsUploadOpen] = useState(false);
  const [shownKeyId, setShownKeyId] = useState<string | null>(null);
  return (
    <CredentialTable<SshPublicKeySummary>
      title="SSH public keys for AWS CodeCommit"
      description="Use SSH public keys to authenticate access to AWS CodeCommit repositories. You can have a maximum of five SSH public keys (active or inactive) at a time."
      learnMoreHref="https://docs.aws.amazon.com/codecommit/latest/userguide/setting-up-ssh-unixes.html"
      noun="SSH public key"
      emptyText="No SSH public keys"
      createLabel="Upload SSH public key"
      maxItems={MAX_SSH_KEYS}
      items={data}
      isLoading={isPending}
      error={error}
      onRetry={() => void refetch()}
      getId={(key) => key.sshPublicKeyId}
      getStatus={(key) => key.status}
      actions={sshKeyActions(userName)}
      extraActions={[
        {
          id: SHOW_KEY_ID,
          text: 'Show SSH key',
          onSelect: (key) => setShownKeyId(key.sshPublicKeyId),
        },
      ]}
      columns={[
        { id: 'id', header: 'SSH key ID', cell: (key) => key.sshPublicKeyId, isRowHeader: true },
        { id: 'uploaded', header: 'Uploaded', cell: (key) => formatDateWithAge(key.uploadDate) },
        { id: 'status', header: 'Status', cell: (key) => <StatusCell status={key.status} /> },
      ]}
      onCreate={() => setIsUploadOpen(true)}
    >
      {isUploadOpen && (
        <UploadTextModal<SshPublicKeySummary>
          title="Upload SSH public key"
          label="SSH public key"
          description="Paste the public key in ssh-rsa or PEM format. The key must have at least 2048 bits."
          confirmLabel="Upload SSH public key"
          emptyMessage="Enter an SSH public key."
          isUploading={uploadKey.isPending}
          upload={(body, callbacks) => uploadKey.mutate(body, callbacks)}
          successMessage={(key) => `SSH public key ${key.sshPublicKeyId} uploaded.`}
          failureMessage="Failed to upload the SSH public key"
          validate={sshPublicKeyError}
          onDismiss={() => setIsUploadOpen(false)}
        />
      )}
      {shownKeyId !== null && (
        <ShowSshKeyModal
          userName={userName}
          keyId={shownKeyId}
          onDismiss={() => setShownKeyId(null)}
        />
      )}
    </CredentialTable>
  );
}

interface ServiceCredentialsCopy {
  title: string;
  description: string;
  learnMoreHref: string;
  noun: string;
  fileSuffix: string;
}

const SERVICE_CREDENTIALS_COPY: Record<'codecommit' | 'cassandra', ServiceCredentialsCopy> = {
  codecommit: {
    title: 'HTTPS Git credentials for AWS CodeCommit',
    description:
      'Generate a user name and password you can use to authenticate HTTPS connections to AWS CodeCommit repositories. You can have a maximum of 2 sets of credentials (active or inactive) at a time.',
    learnMoreHref: 'https://docs.aws.amazon.com/codecommit/latest/userguide/setting-up-gc.html',
    noun: 'HTTPS Git credential',
    fileSuffix: 'codecommit_credentials',
  },
  cassandra: {
    title: 'Credentials for Amazon Keyspaces (for Apache Cassandra)',
    description:
      'Generate a user name and password you can use to authenticate to Amazon Keyspaces. You can have a maximum of two sets of credentials (active or inactive) at a time.',
    learnMoreHref:
      'https://docs.aws.amazon.com/keyspaces/latest/devguide/programmatic.credentials.ssc.html',
    noun: 'Keyspaces credential',
    fileSuffix: 'keyspaces_credentials',
  },
};

/** HTTPS Git credentials and Amazon Keyspaces credentials: generate, reset password. */
export function ServiceCredentialsTable({
  userName,
  service,
}: UserProps & { service: 'codecommit' | 'cassandra' }) {
  const serviceName: CredentialService = `${service}.amazonaws.com`;
  const copy = SERVICE_CREDENTIALS_COPY[service];
  const reportError = useReportError();
  const { notify } = useNotifications();
  const { data, error, isPending, refetch } = useServiceCredentials(userName, serviceName);
  const createCredential = useCreateServiceCredential(userName, serviceName);
  const resetCredential = useResetServiceCredential(userName);
  const [shownCredential, setShownCredential] = useState<NewServiceCredential | null>(null);
  const [resettingId, setResettingId] = useState<string | null>(null);

  function generate(): void {
    createCredential.mutate(undefined, {
      onSuccess: (credential) => {
        notify({
          type: 'success',
          content: `${copy.noun} for ${credential.serviceUserName} generated.`,
        });
        setShownCredential(credential);
      },
      onError: (mutationError) => reportError(mutationError, `Failed to generate the ${copy.noun}`),
    });
  }

  function reset(credentialId: string): void {
    resetCredential.mutate(credentialId, {
      onSuccess: (credential) => {
        setResettingId(null);
        notify({ type: 'success', content: `Password of ${credentialId} reset.` });
        setShownCredential(credential);
      },
    });
  }

  return (
    <CredentialTable<ServiceCredential>
      title={copy.title}
      description={copy.description}
      learnMoreHref={copy.learnMoreHref}
      noun={copy.noun}
      emptyText="No credentials"
      createLabel="Generate credentials"
      maxItems={MAX_SERVICE_CREDENTIALS}
      items={data}
      isLoading={isPending}
      error={error}
      onRetry={() => void refetch()}
      getId={(credential) => credential.serviceSpecificCredentialId}
      getStatus={(credential) => credential.status}
      actions={serviceCredentialActions(userName)}
      extraActions={[
        {
          id: RESET_ID,
          text: 'Reset password',
          onSelect: (credential) => {
            // Without the error of an earlier try
            resetCredential.reset();
            setResettingId(credential.serviceSpecificCredentialId);
          },
        },
      ]}
      columns={[
        {
          id: 'userName',
          header: 'User name',
          cell: (credential) => credential.serviceUserName,
          isRowHeader: true,
        },
        {
          id: 'id',
          header: 'Credential ID',
          cell: (credential) => credential.serviceSpecificCredentialId,
        },
        {
          id: 'created',
          header: 'Created',
          cell: (credential) => formatDateWithAge(credential.createDate),
        },
        {
          id: 'status',
          header: 'Status',
          cell: (credential) => <StatusCell status={credential.status} />,
        },
      ]}
      onCreate={generate}
      isCreating={createCredential.isPending}
    >
      {resettingId !== null && (
        <ConfirmModal
          title="Reset password?"
          confirmLabel="Reset password"
          loading={resetCredential.isPending}
          error={dialogFailure(resetCredential.error, 'Failed to reset the password')}
          onConfirm={() => reset(resettingId)}
          onDismiss={() => setResettingId(null)}
        >
          Reset the password of <b>{resettingId}</b>? The current password stops working at once.
        </ConfirmModal>
      )}
      {shownCredential && (
        <NewCredentialModal
          title="Credentials generated"
          userNameLabel="User name"
          userName={shownCredential.serviceUserName}
          secretLabel="Password"
          secret={shownCredential.secret}
          fileName={`${userName}_${copy.fileSuffix}.csv`}
          onDismiss={() => setShownCredential(null)}
        />
      )}
    </CredentialTable>
  );
}

function GenerateApiKeyModal({
  userName,
  onGenerated,
  onDismiss,
}: UserProps & { onGenerated: (credential: NewServiceCredential) => void; onDismiss: () => void }) {
  const { notify } = useNotifications();
  const createKey = useCreateServiceCredential(userName, 'bedrock.amazonaws.com');
  const [expiry, setExpiry] = useState(DEFAULT_API_KEY_AGE_DAYS);
  const selectedOption = API_KEY_EXPIRY_OPTIONS.find((option) => option.value === expiry);

  function generate(): void {
    createKey.mutate(expiry === NEVER_EXPIRES ? undefined : Number(expiry), {
      onSuccess: (credential) => {
        notify({
          type: 'success',
          content: `API key ${credential.serviceSpecificCredentialId} generated.`,
        });
        onGenerated(credential);
      },
    });
  }

  return (
    <ConfirmModal
      title="Generate API key"
      confirmLabel="Generate API key"
      loading={createKey.isPending}
      error={dialogFailure(createKey.error, 'Failed to generate the API key')}
      onConfirm={generate}
      onDismiss={onDismiss}
    >
      <FormField
        label="API key expiration"
        description="The API key can be used for Amazon Bedrock until it expires."
      >
        <Select
          selectedOption={selectedOption ?? null}
          options={API_KEY_EXPIRY_OPTIONS}
          ariaLabel="API key expiration"
          onChange={({ detail }) =>
            setExpiry(detail.selectedOption.value ?? DEFAULT_API_KEY_AGE_DAYS)
          }
        />
      </FormField>
    </ConfirmModal>
  );
}

/** "API keys": long-term Amazon Bedrock API keys, which IAM stores as service credentials. */
export function ApiKeysTable({ userName }: UserProps) {
  const { data, error, isPending, refetch } = useServiceCredentials(
    userName,
    'bedrock.amazonaws.com',
  );
  const [isGenerateOpen, setIsGenerateOpen] = useState(false);
  const [shownKey, setShownKey] = useState<NewServiceCredential | null>(null);
  return (
    <CredentialTable<ServiceCredential>
      title="API keys"
      description="API keys grant access to specific AWS services. You can have a maximum of two API keys per service (active, inactive, or expired) at a time."
      learnMoreHref="https://docs.aws.amazon.com/bedrock/latest/userguide/api-keys.html"
      noun="API key"
      emptyText="No API keys"
      createLabel="Generate API key"
      maxItems={MAX_SERVICE_CREDENTIALS}
      items={data}
      isLoading={isPending}
      error={error}
      onRetry={() => void refetch()}
      getId={(credential) => credential.serviceSpecificCredentialId}
      getStatus={(credential) => credential.status}
      actions={serviceCredentialActions(userName)}
      columns={[
        {
          id: 'id',
          header: 'API key ID',
          cell: (credential) => credential.serviceSpecificCredentialId,
          isRowHeader: true,
        },
        { id: 'service', header: 'Service', cell: () => 'Amazon Bedrock' },
        {
          id: 'expiration',
          header: 'Expiration',
          cell: (credential) =>
            credential.expirationDate ? formatDateWithAge(credential.expirationDate) : 'Never',
        },
        {
          id: 'created',
          header: 'Created',
          cell: (credential) => formatDateWithAge(credential.createDate),
        },
        {
          id: 'status',
          header: 'Status',
          cell: (credential) => <StatusCell status={credential.status} />,
        },
      ]}
      onCreate={() => setIsGenerateOpen(true)}
    >
      {isGenerateOpen && (
        <GenerateApiKeyModal
          userName={userName}
          onGenerated={(credential) => {
            setIsGenerateOpen(false);
            setShownKey(credential);
          }}
          onDismiss={() => setIsGenerateOpen(false)}
        />
      )}
      {shownKey && (
        <NewCredentialModal
          title="API key generated"
          userNameLabel={null}
          userName={shownKey.serviceUserName}
          secretLabel="API key"
          secret={shownKey.secret}
          fileName={`${userName}_api_key.csv`}
          onDismiss={() => setShownKey(null)}
        />
      )}
    </CredentialTable>
  );
}

export function SigningCertificatesTable({ userName }: UserProps) {
  const { data, error, isPending, refetch } = useSigningCertificates(userName);
  const uploadCertificate = useUploadSigningCertificate(userName);
  const [isUploadOpen, setIsUploadOpen] = useState(false);
  return (
    <CredentialTable<SigningCertificate>
      title="X.509 Signing certificates"
      description="Use X.509 certificates to make secure SOAP-protocol requests to some AWS services. You can have a maximum of two X.509 certificates (active or inactive) at a time."
      learnMoreHref="https://docs.aws.amazon.com/IAM/latest/UserGuide/id_credentials_server-certs.html"
      noun="X.509 certificate"
      emptyText="No X.509 certificates"
      createLabel="Upload"
      maxItems={MAX_SIGNING_CERTIFICATES}
      items={data}
      isLoading={isPending}
      error={error}
      onRetry={() => void refetch()}
      getId={(certificate) => certificate.certificateId}
      getStatus={(certificate) => certificate.status}
      actions={signingCertificateActions(userName)}
      columns={[
        {
          id: 'id',
          header: 'Certificate ID',
          cell: (certificate) => certificate.certificateId,
          isRowHeader: true,
        },
        {
          id: 'uploaded',
          header: 'Uploaded',
          cell: (certificate) => formatDateWithAge(certificate.uploadDate),
        },
        {
          id: 'status',
          header: 'Status',
          cell: (certificate) => <StatusCell status={certificate.status} />,
        },
      ]}
      onCreate={() => setIsUploadOpen(true)}
    >
      {isUploadOpen && (
        <UploadTextModal<SigningCertificate>
          title="Upload X.509 certificate"
          label="Certificate body"
          description="Paste the PEM-encoded certificate, from -----BEGIN CERTIFICATE----- to -----END CERTIFICATE-----."
          confirmLabel="Upload certificate"
          emptyMessage="Enter a certificate body."
          isUploading={uploadCertificate.isPending}
          upload={(body, callbacks) => uploadCertificate.mutate(body, callbacks)}
          successMessage={(certificate) =>
            `X.509 certificate ${certificate.certificateId} uploaded.`
          }
          failureMessage="Failed to upload the X.509 certificate"
          validate={certificateError}
          onDismiss={() => setIsUploadOpen(false)}
        />
      )}
    </CredentialTable>
  );
}
