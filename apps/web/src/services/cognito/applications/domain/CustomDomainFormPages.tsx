import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { CertificateActions } from '../../../../components/CertificateActions';
import { CertificateSelect } from '../../../../components/CertificateSelect';
import { dialogFailure } from '../../../../components/dialog-failure';
import { NotFoundState } from '../../../../components/NotFoundState';
import { useNotifications } from '../../../../shell/notifications';
import { SettingsForm } from '../../authentication/components/SettingsForm';
import { changesSince } from '../../changes-since';
import { useUserPool } from '../../cognito-queries';
import { EditFormLoader } from '../../EditFormLoader';
import { applicationsPaths } from '../applications-paths';
import {
  useCreateCustomDomain,
  useCustomDomain,
  useUpdateCustomDomain,
} from '../applications-queries';
import type { CustomDomain, ManagedLoginVersion } from '../applications-types';
import { BrandingVersionField } from './BrandingVersionField';
import { defaultVersion, DOMAIN_NAME_CONSTRAINT, validateDomainName } from './domain-options';

const HTTP_BAD_REQUEST = 400;

function CertificateField({
  certificateArn,
  errorText,
  onChange,
}: {
  certificateArn: string | null;
  errorText?: string;
  onChange: (certificateArn: string | null) => void;
}) {
  return (
    <FormField
      label="ACM certificate"
      description="Choose an issued certificate in US East (N. Virginia) that covers the domain."
      // The ARN also names a certificate that is no longer in ACM, which the list cannot show
      constraintText={certificateArn ?? undefined}
      errorText={errorText}
      secondaryControl={<CertificateActions />}
      stretch
    >
      <CertificateSelect
        certificateArn={certificateArn}
        invalid={Boolean(errorText)}
        notIssuedReason="Cognito takes only an issued certificate."
        onChange={onChange}
      />
    </FormField>
  );
}

/** Built without a capture. */
export function CreateCustomDomainPage() {
  const { poolId = '' } = useParams();
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const createDomain = useCreateCustomDomain(poolId);
  const { data: pool } = useUserPool(poolId);
  const [name, setName] = useState('');
  const [certificateArn, setCertificateArn] = useState<string | null>(null);
  const [chosenVersion, setChosenVersion] = useState<ManagedLoginVersion>();
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const version = chosenVersion ?? defaultVersion(pool?.tier);
  const domainPath = applicationsPaths.domain(poolId);
  const trimmed = name.trim();
  // A name that another user pool has: Cognito's message belongs under the field
  const isNameRejected = createDomain.error?.status === HTTP_BAD_REQUEST;
  const rejection =
    isNameRejected && createDomain.variables?.domain === trimmed
      ? createDomain.error?.message
      : undefined;
  const nameError = rejection ?? (hasSubmitted ? validateDomainName(name) : undefined);

  function submit(): void {
    setHasSubmitted(true);
    if (validateDomainName(name) || !certificateArn) return;
    createDomain.mutate(
      { domain: trimmed, certificateArn, managedLoginVersion: version },
      {
        onSuccess: (domain) => {
          notify({
            type: 'success',
            header: `Domain ${domain.domain} created.`,
            content: `Create an alias record in your domain's DNS that points to ${domain.aliasTarget ?? 'the alias target'}.`,
          });
          navigate(domainPath);
        },
      },
    );
  }

  // Reached by URL on a pool that has one: creating another would fail
  if (pool?.customDomain) {
    return (
      <Form
        header={<Header variant="h1">Create custom domain</Header>}
        actions={
          <Button variant="primary" onClick={() => navigate(domainPath)}>
            Go to Domain
          </Button>
        }
      >
        <Alert type="info" header="This user pool already has a custom domain">
          {`A user pool has one custom domain: ${pool.customDomain}. Edit or delete it on the Domain page.`}
        </Alert>
      </Form>
    );
  }

  return (
    <SettingsForm
      title="Create custom domain"
      submitLabel="Create custom domain"
      cancelPath={domainPath}
      isSubmitting={createDomain.isPending}
      failure={
        isNameRejected
          ? undefined
          : dialogFailure(createDomain.error, 'Failed to create the custom domain')
      }
      onSubmit={submit}
    >
      <Container header={<Header variant="h2">Custom domain</Header>}>
        <SpaceBetween size="l">
          <FormField
            label="Custom domain"
            description="Enter the domain that hosts your managed login pages. You must own it and be able to change its DNS records."
            constraintText={DOMAIN_NAME_CONSTRAINT}
            errorText={nameError}
          >
            <Input
              value={name}
              placeholder="auth.example.com"
              onChange={({ detail }) => setName(detail.value)}
            />
          </FormField>
          <CertificateField
            certificateArn={certificateArn}
            errorText={hasSubmitted && !certificateArn ? 'Choose a certificate.' : undefined}
            onChange={setCertificateArn}
          />
          <BrandingVersionField
            poolId={poolId}
            tier={pool?.tier}
            value={version}
            onChange={setChosenVersion}
          />
        </SpaceBetween>
      </Container>
    </SettingsForm>
  );
}

function EditCustomDomainForm({ poolId, opened }: { poolId: string; opened: CustomDomain }) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const updateDomain = useUpdateCustomDomain(poolId);
  const { data: pool } = useUserPool(poolId);
  const [certificateArn, setCertificateArn] = useState(opened.certificateArn);
  const [version, setVersion] = useState(opened.managedLoginVersion);
  const domainPath = applicationsPaths.domain(poolId);

  function submit(): void {
    const changes = changesSince(
      {
        certificateArn: opened.certificateArn ?? undefined,
        managedLoginVersion: opened.managedLoginVersion,
      },
      { certificateArn: certificateArn ?? undefined, managedLoginVersion: version },
    );
    if (!changes) {
      navigate(domainPath);
      return;
    }
    updateDomain.mutate(changes, {
      onSuccess: () => {
        notify({ type: 'success', content: `Domain ${opened.domain} updated.` });
        navigate(domainPath);
      },
    });
  }

  return (
    <SettingsForm
      title="Edit custom domain"
      cancelPath={domainPath}
      isSubmitting={updateDomain.isPending}
      failure={dialogFailure(updateDomain.error, 'Failed to update the custom domain')}
      onSubmit={submit}
    >
      <Container header={<Header variant="h2">Custom domain</Header>}>
        <SpaceBetween size="l">
          <FormField label="Domain">
            <Box>{opened.domain}</Box>
          </FormField>
          <CertificateField certificateArn={certificateArn} onChange={setCertificateArn} />
          <BrandingVersionField
            poolId={poolId}
            tier={pool?.tier}
            value={version}
            onChange={setVersion}
          />
        </SpaceBetween>
      </Container>
    </SettingsForm>
  );
}

/** Built without a capture. The name of a custom domain cannot be changed. */
export function EditCustomDomainPage() {
  const { poolId = '' } = useParams();
  const noDomain = (
    <NotFoundState
      title="No custom domain"
      message="This user pool has no custom domain to edit."
      backHref={applicationsPaths.domain(poolId)}
      backText="Go to Domain"
    />
  );
  return (
    <EditFormLoader
      query={useCustomDomain(poolId)}
      resourceLabel="custom domain"
      notFound={noDomain}
    >
      {(domain) => (domain ? <EditCustomDomainForm poolId={poolId} opened={domain} /> : noDomain)}
    </EditFormLoader>
  );
}
