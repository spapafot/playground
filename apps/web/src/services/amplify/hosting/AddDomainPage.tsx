import {
  Alert,
  Autocomplete,
  Button,
  CheckboxField,
  Divider,
  Heading,
  Text,
} from '@aws-amplify/ui-react';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { DoubleClickGuard } from '../../../components/DoubleClickGuard';
import { useHostedZones } from '../../route53/route53-queries';
import { amplifyPaths } from '../amplify-paths';
import { useAmplifyBranches } from '../amplify-queries';
import type { AmplifyApp, AmplifyBranch } from '../amplify-types';
import { productionBranchOf } from '../overview/production-branch';
import {
  ErrorState,
  HEADING_FONT_SIZE,
  Icon,
  LoadingState,
  PageHeading,
  useAmplifyToast,
} from '../ui';
import { AppPage, useAppIdParam, type AppPageContentProps } from './AppPage';
import {
  domainNameError,
  hasDomain,
  hostedZoneNames,
  subDomainInputs,
  type SubDomainDraft,
} from './domain-model';
import { DomainsDescription } from './DomainsDescription';
import { useCreateDomain, useCustomDomains } from './hosting-queries';
import { SubDomainRows, subDomainRowsValid } from './SubDomainRows';

const DOMAIN_LABEL = 'Enter your root domain (e.g. yourdomain.com)';

/** Add domain (capture 20), then the subdomain setup built without a capture. */
export function AddDomainPage() {
  const appId = useAppIdParam();
  return (
    <AppPage
      crumbs={[
        { text: 'Hosting: Domain management', href: amplifyPaths.domains(appId) },
        { text: 'Add domain' },
      ]}
      content={AddDomainForm}
    />
  );
}

function AddDomainForm({ app }: AppPageContentProps) {
  const navigate = useNavigate();
  const domains = useCustomDomains(app.appId);
  const branches = useAmplifyBranches(app.appId);
  const hostedZones = useHostedZones();
  const [domainName, setDomainName] = useState('');
  const [checked, setChecked] = useState<{ domainName: string; taken: boolean } | null>(null);
  const [fieldError, setFieldError] = useState<string | undefined>();

  function changeDomain(value: string): void {
    setDomainName(value);
    setChecked(null);
    setFieldError(undefined);
  }

  function checkAvailability(): void {
    const name = domainName.trim().toLowerCase().replace(/\.$/, '');
    const error = domainNameError(name);
    setFieldError(error);
    if (error) {
      return;
    }
    setChecked({ domainName: name, taken: hasDomain(domains.data ?? [], name) });
  }

  const loadError = domains.error ?? branches.error;
  if (loadError) {
    return (
      <ErrorState
        heading="Failed to load the app's domains"
        error={loadError}
        onRetry={() => {
          void domains.refetch();
          void branches.refetch();
        }}
      />
    );
  }
  if (!domains.data || !branches.data) {
    return <LoadingState text="Loading domains" />;
  }

  return (
    <div className="pg-amh-stack">
      <PageHeading title="Add domain" description={<DomainsDescription />} />
      <div className="pg-amh-stack pg-amh-stack--small">
        <div className="pg-amh-domain-row">
          <Autocomplete
            label={DOMAIN_LABEL}
            labelHidden
            placeholder={DOMAIN_LABEL}
            options={hostedZoneNames(hostedZones.data ?? []).map((name) => ({
              id: name,
              label: name,
            }))}
            value={domainName}
            hasError={fieldError !== undefined}
            errorMessage={fieldError}
            onChange={(event) => changeDomain(event.target.value)}
            onSelect={({ label }) => changeDomain(label)}
            onClear={() => changeDomain('')}
          />
          <Button
            title="Refresh hosted zones"
            aria-label="Refresh hosted zones"
            isDisabled={hostedZones.isFetching}
            onClick={() => void hostedZones.refetch()}
          >
            <Icon name="refresh-cw" size={14} />
          </Button>
        </div>
        <div className="pg-amh-hint">
          <Icon name="info" size={14} />
          <Text variation="secondary">Enter the name of your root domain</Text>
        </div>
        <Text variation="secondary">
          When Route 53 has a hosted zone for the domain, the emulator writes a CNAME record for
          each subdomain into it, in place of a CNAME record of the same name, and deletes these
          records with the domain.
        </Text>
        {hostedZones.isError && (
          <Text variation="warning">
            The hosted zones couldn&apos;t be loaded: {hostedZones.error.message} Enter the domain
            instead.
          </Text>
        )}
      </div>
      {checked === null ? (
        <div className="pg-amh-form-footer">
          <Divider />
          <div className="pg-amh-actions">
            <Button onClick={() => void navigate(amplifyPaths.domains(app.appId))}>Cancel</Button>
            <Button
              variation="primary"
              isDisabled={domainName.trim() === ''}
              onClick={checkAvailability}
            >
              Check domain availability
            </Button>
          </div>
        </div>
      ) : (
        <DomainSetup
          app={app}
          branches={branches.data}
          domainName={checked.domainName}
          taken={checked.taken}
        />
      )}
    </div>
  );
}

interface DomainSetupProps {
  app: AmplifyApp;
  branches: AmplifyBranch[];
  domainName: string;
  taken: boolean;
}

function DomainSetup({ app, branches, domainName, taken }: DomainSetupProps) {
  const navigate = useNavigate();
  const toast = useAmplifyToast();
  const create = useCreateDomain(app.appId);
  const defaultBranch = productionBranchOf(app, branches)?.branchName ?? '';
  const [rows, setRows] = useState<SubDomainDraft[]>([
    { key: 0, prefix: '', branchName: defaultBranch },
    { key: 1, prefix: 'www', branchName: defaultBranch },
  ]);
  const [redirectRootToWww, setRedirectRootToWww] = useState(true);
  const [showErrors, setShowErrors] = useState(false);

  function addDomain(): void {
    setShowErrors(true);
    if (!subDomainRowsValid(rows)) {
      return;
    }
    create.mutate(
      { domainName, subDomains: subDomainInputs(rows), redirectRootToWww },
      {
        onSuccess: () => {
          toast.show({ type: 'success', message: `Successfully added ${domainName}.` });
          void navigate(amplifyPaths.domains(app.appId));
        },
      },
    );
  }

  const cancel = (
    <Button onClick={() => void navigate(amplifyPaths.domains(app.appId))}>Cancel</Button>
  );

  if (taken) {
    return (
      <div className="pg-amh-stack">
        <Alert variation="error">{domainName} is already added to this app.</Alert>
        <div className="pg-amh-form-footer">
          <Divider />
          <div className="pg-amh-actions">{cancel}</div>
        </div>
      </div>
    );
  }

  return (
    <div className="pg-amh-stack">
      <Alert variation="success">{domainName} is available.</Alert>
      <section className="pg-amh-stack pg-amh-stack--medium" aria-label="Subdomains">
        <Heading level={2} fontSize={HEADING_FONT_SIZE[2]}>
          Subdomains
        </Heading>
        <SubDomainRows
          rows={rows}
          branchNames={branches.map((branch) => branch.branchName)}
          defaultBranch={defaultBranch}
          showErrors={showErrors}
          onChange={setRows}
        />
      </section>
      <CheckboxField
        label={`Set up redirect from https://${domainName} to https://www.${domainName}`}
        name="redirectRootToWww"
        checked={redirectRootToWww}
        onChange={(event) => setRedirectRootToWww(event.target.checked)}
      />
      {create.isError && (
        <Alert variation="error" heading="Failed to add the domain">
          {create.error.message}
        </Alert>
      )}
      <div className="pg-amh-form-footer">
        <Divider />
        <div className="pg-amh-actions">
          {cancel}
          <DoubleClickGuard>
            <Button variation="primary" isLoading={create.isPending} onClick={addDomain}>
              Add domain
            </Button>
          </DoubleClickGuard>
        </div>
      </div>
    </div>
  );
}
