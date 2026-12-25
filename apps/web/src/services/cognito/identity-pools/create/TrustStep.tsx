import Alert from '@cloudscape-design/components/alert';
import ColumnLayout from '@cloudscape-design/components/column-layout';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Link from '@cloudscape-design/components/link';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { InfoLink } from '../../../../components/InfoLink';
import { GroupCheckbox } from '../../components/GroupCheckbox';
import type { ProviderKind } from '../identity-pool-types';
import { PROVIDER_SOURCES } from '../provider-sources';
import type { CreateIdentityPoolValues, TrustErrors } from './create-identity-pool-form';

const ACCESS_COLUMNS = 2;
const SOURCE_COLUMNS = 3;

export function GuestAccessWarning() {
  return (
    <Alert type="warning">
      An identity pool with guest access distributes AWS credentials that authorize access to
      resources in your AWS account. Your IAM policy for guest users must permit access only to
      resources that you want to be available to anyone on the internet.{' '}
      <Link
        external
        href="https://docs.aws.amazon.com/cognito/latest/developerguide/identity-pools.html#enable-or-disable-unauthenticated-identities"
      >
        Learn more
      </Link>
    </Alert>
  );
}

interface TrustStepProps {
  values: CreateIdentityPoolValues;
  errors: TrustErrors;
  onChange: (changes: Partial<CreateIdentityPoolValues>) => void;
}

export function TrustStep({ values, errors, onChange }: TrustStepProps) {
  function toggleSource(kind: ProviderKind, isChosen: boolean): void {
    const others = values.sources.filter((source) => source !== kind);
    onChange({ sources: isChosen ? [...others, kind] : others });
  }

  return (
    <Container
      header={
        <Header
          variant="h2"
          description="Choose the sources that your identity pool trusts to generate identities and issue credentials."
        >
          Authentication
        </Header>
      }
    >
      <SpaceBetween size="l">
        <FormField
          label="User access"
          info={<InfoLink topic="User access" />}
          description="Configure your identity pool to generate credentials for users authenticated by third parties, and optionally, unauthenticated guests."
          errorText={errors.userAccess}
          stretch
        >
          <div role="group" aria-label="User access">
            <ColumnLayout columns={ACCESS_COLUMNS}>
              <GroupCheckbox
                label="Authenticated access"
                description="Issue credentials to authenticated users from trusted identity providers."
                checked={values.hasAuthenticatedAccess}
                onChange={(hasAuthenticatedAccess) => onChange({ hasAuthenticatedAccess })}
              />
              <GroupCheckbox
                label="Guest access"
                description="Issue guest-access credentials to anyone with internet access. Use guest access with AWS resources such as public APIs and graphics assets."
                checked={values.hasGuestAccess}
                onChange={(hasGuestAccess) => onChange({ hasGuestAccess })}
              />
            </ColumnLayout>
          </div>
        </FormField>
        {values.hasGuestAccess && <GuestAccessWarning />}
        {values.hasAuthenticatedAccess && (
          <FormField
            label="Authenticated identity sources"
            info={<InfoLink topic="Authenticated identity sources" />}
            description="Configure identity providers to be the source of your authenticated identities. Amazon Cognito issues temporary credentials in exchange for tokens or assertions from your providers."
            errorText={errors.sources}
            stretch
          >
            <div role="group" aria-label="Authenticated identity sources">
              <ColumnLayout columns={SOURCE_COLUMNS}>
                {PROVIDER_SOURCES.map((source) => (
                  <GroupCheckbox
                    key={source.kind}
                    label={source.label}
                    description={source.trustDescription}
                    checked={values.sources.includes(source.kind)}
                    onChange={(isChosen) => toggleSource(source.kind, isChosen)}
                  />
                ))}
              </ColumnLayout>
            </div>
          </FormField>
        )}
      </SpaceBetween>
    </Container>
  );
}
