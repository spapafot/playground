import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { type ApiError, isNotFound } from '../../../../api/client';
import { FormActions } from '../../../../components/FormActions';
import { LoadingState } from '../../../../components/LoadingState';
import { NotFoundState } from '../../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../../components/ResourceErrorAlert';
import { DEFAULT_REGION } from '../../../../config';
import { useNotifications, useReportError } from '../../../../shell/notifications';
import { useUserPool } from '../../cognito-queries';
import { applicationsPaths, cognitoDomainUrl } from '../applications-paths';
import {
  useCreateDomain,
  useDomain,
  useUpdateDomain,
  useUpdateIssuer,
} from '../applications-queries';
import type { IssuerType, ManagedLoginVersion, PoolDomain } from '../applications-types';
import {
  BRANDING_VERSION_OPTIONS,
  DOMAIN_PREFIX_CONSTRAINT,
  ISSUER_TYPE_OPTIONS,
  MANAGED_LOGIN_VERSION,
  validateDomainPrefix,
} from './domain-options';

const HTTP_BAD_REQUEST = 400;
const DOMAIN_SUFFIX = `.auth.${DEFAULT_REGION}.amazoncognito.com`;

function BrandingVersionField({
  value,
  onChange,
}: {
  value: ManagedLoginVersion;
  onChange: (version: ManagedLoginVersion) => void;
}) {
  return (
    <FormField
      label="Branding version"
      description="Choose the sign-up and sign-in pages that this domain serves."
    >
      <RadioGroup
        ariaLabel="Branding version"
        value={String(value)}
        items={BRANDING_VERSION_OPTIONS.map((option) => ({
          value: String(option.value),
          label: option.label,
          description: option.description,
        }))}
        onChange={({ detail }) => onChange(Number(detail.value) as ManagedLoginVersion)}
      />
    </FormField>
  );
}

/** Built without a capture. The emulator applies Cognito's prefix rules and reserved words. */
export function CreateDomainPage() {
  const { poolId = '' } = useParams();
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const createDomain = useCreateDomain(poolId);
  const [prefix, setPrefix] = useState('');
  const [version, setVersion] = useState<ManagedLoginVersion>(MANAGED_LOGIN_VERSION);
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const [rejection, setRejection] = useState<{ prefix: string; message: string } | null>(null);
  const { data: pool } = useUserPool(poolId);
  const domainPath = applicationsPaths.domain(poolId);
  const trimmed = prefix.trim();
  const prefixError =
    rejection?.prefix === trimmed
      ? rejection.message
      : hasSubmitted
        ? validateDomainPrefix(prefix)
        : undefined;

  function submit(event: FormEvent): void {
    event.preventDefault();
    setHasSubmitted(true);
    if (validateDomainPrefix(prefix)) return;
    createDomain.mutate(
      { prefix: trimmed, managedLoginVersion: version },
      {
        onSuccess: (domain) => {
          notify({
            type: 'success',
            content: `Domain ${cognitoDomainUrl(domain.prefix)} created.`,
          });
          navigate(domainPath);
        },
        onError: (error: ApiError) => {
          // A taken prefix or a reserved word: the emulator's message belongs under the field
          if (error.status === HTTP_BAD_REQUEST) {
            setRejection({ prefix: trimmed, message: error.message });
            return;
          }
          reportError(error, 'Failed to create the Cognito domain');
        },
      },
    );
  }

  // Reached by URL on a pool that has a domain: a pool has one, so creating another would fail
  if (pool?.domain) {
    return (
      <Form
        header={<Header variant="h1">Create Cognito domain</Header>}
        actions={
          <Button variant="primary" onClick={() => navigate(domainPath)}>
            Go to Domain
          </Button>
        }
      >
        <Alert type="info" header="This user pool already has a Cognito domain">
          {`A user pool has one Cognito domain: ${cognitoDomainUrl(pool.domain)}. Edit or delete it on the Domain page.`}
        </Alert>
      </Form>
    );
  }

  return (
    <form onSubmit={submit}>
      <Form
        header={<Header variant="h1">Create Cognito domain</Header>}
        actions={
          <FormActions
            submitLabel="Create Cognito domain"
            isSubmitting={createDomain.isPending}
            onCancel={() => navigate(domainPath)}
          />
        }
      >
        <Container header={<Header variant="h2">Cognito domain</Header>}>
          <SpaceBetween size="l">
            <FormField
              label="Cognito domain"
              description="Enter the prefix of the domain that hosts your managed login pages."
              constraintText={DOMAIN_PREFIX_CONSTRAINT}
              errorText={prefixError}
              secondaryControl={<Box padding={{ top: 'xxs' }}>{DOMAIN_SUFFIX}</Box>}
            >
              <Input
                value={prefix}
                placeholder="my-app"
                onChange={({ detail }) => setPrefix(detail.value)}
              />
            </FormField>
            <BrandingVersionField value={version} onChange={setVersion} />
          </SpaceBetween>
        </Container>
      </Form>
    </form>
  );
}

function EditDomainForm({ poolId, domain }: { poolId: string; domain: PoolDomain }) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const updateDomain = useUpdateDomain(poolId);
  const [version, setVersion] = useState(domain.managedLoginVersion);
  const domainPath = applicationsPaths.domain(poolId);

  function submit(event: FormEvent): void {
    event.preventDefault();
    updateDomain.mutate(version, {
      onSuccess: () => {
        notify({ type: 'success', content: `Domain ${domain.prefix} updated.` });
        navigate(domainPath);
      },
      onError: (error) => reportError(error, 'Failed to update the Cognito domain'),
    });
  }

  return (
    <form onSubmit={submit}>
      <Form
        header={<Header variant="h1">Edit Cognito domain</Header>}
        actions={
          <FormActions
            submitLabel="Save changes"
            isSubmitting={updateDomain.isPending}
            onCancel={() => navigate(domainPath)}
          />
        }
      >
        <Container header={<Header variant="h2">Cognito domain</Header>}>
          <SpaceBetween size="l">
            <FormField label="Domain">
              <Box>{cognitoDomainUrl(domain.prefix)}</Box>
            </FormField>
            <BrandingVersionField value={version} onChange={setVersion} />
          </SpaceBetween>
        </Container>
      </Form>
    </form>
  );
}

/** Built without a capture; the console's path is .../domain/cognito/edit/branding. */
export function EditDomainPage() {
  const { poolId = '' } = useParams();
  const { data: domain, error, refetch } = useDomain(poolId);
  const domainPath = applicationsPaths.domain(poolId);

  if (domain === null || isNotFound(error)) {
    return (
      <NotFoundState
        title="No Cognito domain"
        message="This user pool has no Cognito domain to edit."
        backHref={domainPath}
        backText="Go to Domain"
      />
    );
  }
  if (error) {
    return (
      <ResourceErrorAlert error={error} resourceLabel="domain" onRetry={() => void refetch()} />
    );
  }
  if (!domain) return <LoadingState text="Loading domain" />;
  return <EditDomainForm poolId={poolId} domain={domain} />;
}

function EditIssuerForm({ poolId, issuerType }: { poolId: string; issuerType: IssuerType }) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const updateIssuer = useUpdateIssuer(poolId);
  const [value, setValue] = useState<IssuerType>(issuerType);
  const domainPath = applicationsPaths.domain(poolId);

  function submit(event: FormEvent): void {
    event.preventDefault();
    updateIssuer.mutate(value, {
      onSuccess: () => {
        notify({ type: 'success', content: 'Issuer updated.' });
        navigate(domainPath);
      },
      onError: (error) => reportError(error, 'Failed to update the issuer'),
    });
  }

  return (
    <form onSubmit={submit}>
      <Form
        header={<Header variant="h1">Edit issuer</Header>}
        actions={
          <FormActions
            submitLabel="Save changes"
            isSubmitting={updateIssuer.isPending}
            onCancel={() => navigate(domainPath)}
          />
        }
      >
        <Container header={<Header variant="h2">Issuer</Header>}>
          <FormField label="Issuer type">
            <RadioGroup
              ariaLabel="Issuer type"
              value={value}
              items={ISSUER_TYPE_OPTIONS.map((option) => ({ ...option }))}
              onChange={({ detail }) => setValue(detail.value as IssuerType)}
            />
          </FormField>
        </Container>
      </Form>
    </form>
  );
}

/** Built without a capture. Saves IssuerConfiguration through updateUserPool. */
export function EditIssuerPage() {
  const { poolId = '' } = useParams();
  const { data: pool, error, refetch } = useUserPool(poolId);
  if (isNotFound(error)) {
    return (
      <NotFoundState
        title="User pool not found"
        message={`The user pool ${poolId} does not exist.`}
        backHref={applicationsPaths.domain(poolId)}
        backText="Go to Domain"
      />
    );
  }
  if (error) {
    return (
      <ResourceErrorAlert error={error} resourceLabel="issuer" onRetry={() => void refetch()} />
    );
  }
  if (!pool) return <LoadingState text="Loading issuer" />;
  return <EditIssuerForm poolId={poolId} issuerType={pool.issuerType} />;
}
