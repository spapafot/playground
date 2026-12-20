import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import RadioGroup from '@cloudscape-design/components/radio-group';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Tiles from '@cloudscape-design/components/tiles';

import { DEFAULT_ACCOUNT_ID } from '../../../config';
import { PolicyEditor } from '../components/PolicyEditor';
import { SamlContainer, WebIdentityContainer } from './FederatedEntityContainers';
import {
  type AccountScope,
  findUseCase,
  type RoleWizardValues,
  SERVICE_USE_CASES,
  type TrustedEntityErrors,
  type TrustedEntityType,
} from './role-wizard-model';

const TILE_COLUMNS = 3;

const ENTITY_TYPE_TILES: { value: TrustedEntityType; label: string; description: string }[] = [
  {
    value: 'AWS_SERVICE',
    label: 'AWS service',
    description:
      'Allow AWS services like EC2, Lambda, or others to perform actions in this account.',
  },
  {
    value: 'AWS_ACCOUNT',
    label: 'AWS account',
    description:
      'Allow entities in other AWS accounts belonging to you or a 3rd party to perform actions in this account.',
  },
  {
    value: 'WEB_IDENTITY',
    label: 'Web identity',
    description:
      'Allows users federated by the specified external web identity provider to assume this role to perform actions in this account.',
  },
  {
    value: 'SAML',
    label: 'SAML 2.0 federation',
    description:
      'Allow users federated with SAML 2.0 from a corporate directory to perform actions in this account.',
  },
  {
    value: 'CUSTOM_TRUST_POLICY',
    label: 'Custom trust policy',
    description:
      'Create a custom trust policy to enable others to perform actions in this account.',
  },
];

const SERVICE_OPTIONS = SERVICE_USE_CASES.map((useCase) => ({
  value: useCase.value,
  label: useCase.serviceLabel,
}));

interface TrustedEntityStepProps {
  values: RoleWizardValues;
  errors: TrustedEntityErrors;
  onChange: (changes: Partial<RoleWizardValues>) => void;
  onSelectService: (serviceValue: string) => void;
}

function UseCaseContainer({ values, errors, onSelectService }: TrustedEntityStepProps) {
  const useCase = findUseCase(values.serviceValue);
  const selectedOption = SERVICE_OPTIONS.find((option) => option.value === values.serviceValue);

  return (
    <Container
      header={
        <Header
          variant="h2"
          description="Allow an AWS service like EC2, Lambda, or others to perform actions in this account."
        >
          Use case
        </Header>
      }
    >
      <SpaceBetween size="l">
        <FormField label="Service or use case" errorText={errors.serviceValue}>
          <Select
            selectedOption={selectedOption ?? null}
            options={SERVICE_OPTIONS}
            placeholder="Choose a service or use case"
            filteringType="auto"
            ariaLabel="Service or use case"
            onChange={({ detail }) => onSelectService(detail.selectedOption.value ?? '')}
          />
        </FormField>
        {useCase && (
          <RadioGroup
            value={useCase.value}
            ariaLabel="Use case"
            items={[
              {
                value: useCase.value,
                label: useCase.useCaseLabel,
                description: useCase.description,
              },
            ]}
          />
        )}
      </SpaceBetween>
    </Container>
  );
}

/** Built without a capture, from the console's AWS account panel. */
function AccountContainer({ values, errors, onChange }: TrustedEntityStepProps) {
  return (
    <Container header={<Header variant="h2">An AWS account</Header>}>
      <SpaceBetween size="m">
        <RadioGroup
          value={values.accountScope}
          ariaLabel="AWS account"
          items={[
            { value: 'this', label: `This account (${DEFAULT_ACCOUNT_ID})` },
            { value: 'other', label: 'Another AWS account' },
          ]}
          onChange={({ detail }) => onChange({ accountScope: detail.value as AccountScope })}
        />
        {values.accountScope === 'other' && (
          <FormField
            label="Account ID"
            constraintText="Identifier of the account that can use this role."
            errorText={errors.otherAccountId}
          >
            <Input
              value={values.otherAccountId}
              inputMode="numeric"
              onChange={({ detail }) => onChange({ otherAccountId: detail.value })}
            />
          </FormField>
        )}
      </SpaceBetween>
    </Container>
  );
}

function CustomTrustPolicyContainer({ values, errors, onChange }: TrustedEntityStepProps) {
  return (
    <Container header={<Header variant="h2">Custom trust policy</Header>}>
      <PolicyEditor
        value={values.customTrustPolicy}
        ariaLabel="Custom trust policy document"
        errorText={errors.customTrustPolicy}
        onChange={(customTrustPolicy) => onChange({ customTrustPolicy })}
      />
    </Container>
  );
}

export function TrustedEntityStep(props: TrustedEntityStepProps) {
  const { values, onChange } = props;
  return (
    <SpaceBetween size="l">
      <Container header={<Header variant="h2">Trusted entity type</Header>}>
        <Tiles
          columns={TILE_COLUMNS}
          value={values.entityType}
          ariaLabel="Trusted entity type"
          items={ENTITY_TYPE_TILES}
          onChange={({ detail }) => onChange({ entityType: detail.value as TrustedEntityType })}
        />
      </Container>
      {values.entityType === 'AWS_SERVICE' && <UseCaseContainer {...props} />}
      {values.entityType === 'AWS_ACCOUNT' && <AccountContainer {...props} />}
      {values.entityType === 'WEB_IDENTITY' && <WebIdentityContainer {...props} />}
      {values.entityType === 'SAML' && <SamlContainer {...props} />}
      {values.entityType === 'CUSTOM_TRUST_POLICY' && <CustomTrustPolicyContainer {...props} />}
    </SpaceBetween>
  );
}
