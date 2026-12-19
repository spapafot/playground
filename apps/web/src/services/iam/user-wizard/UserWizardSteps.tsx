import Alert from '@cloudscape-design/components/alert';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import Link from '@cloudscape-design/components/link';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table from '@cloudscape-design/components/table';
import Tiles from '@cloudscape-design/components/tiles';

import { EmptyState } from '../../../components/EmptyState';
import { TagsEditor } from '../../../components/TagsEditor';
import { GroupPickerTable } from '../components/GroupPickerTable';
import { PolicyPickerTable } from '../components/PolicyPickerTable';
import { policyNameFromArn } from '../iam-names';
import { usePolicies } from '../iam-queries';
import { chosenBoundaryArn } from '../permissions-boundary/boundary-choice';
import { BoundaryChooser } from '../permissions-boundary/BoundaryChooser';
import type { PermissionsOption, UserDetailsErrors, UserWizardValues } from './user-wizard-model';

const USER_NAME_CONSTRAINT =
  'The user name can have up to 64 characters. Valid characters: A-Z, a-z, 0-9, and + = , . @ _ - (hyphen)';
const PROGRAMMATIC_ACCESS_INFO =
  'If you are creating programmatic access through access keys or service-specific credentials ' +
  'for AWS CodeCommit or Amazon Keyspaces, you can generate them after you create this IAM user.';
const ACCESS_KEYS_DOCUMENTATION_URL =
  'https://docs.aws.amazon.com/IAM/latest/UserGuide/id_credentials_access-keys.html';
const TAGS_DESCRIPTION =
  'Tags are key-value pairs you can add to AWS resources to help identify, organize, or search ' +
  'for resources. Choose any tags you want to associate with this user.';
/** The console lays the options out in three columns; Playground keeps two of the three. */
const PERMISSIONS_OPTION_COLUMNS = 3;
const USER_DETAIL_COLUMNS = 3;

const PERMISSIONS_OPTIONS: { value: PermissionsOption; label: string; description: string }[] = [
  {
    value: 'addUserToGroup',
    label: 'Add user to group',
    description:
      'Add user to an existing group, or create a new group. We recommend using groups to manage user permissions by job function.',
  },
  {
    value: 'attachPoliciesDirectly',
    label: 'Attach policies directly',
    description:
      'Attach a managed policy directly to a user. As a best practice, we recommend attaching policies to a group instead. Then, add the user to the appropriate group.',
  },
];

interface StepProps {
  values: UserWizardValues;
  onChange: (changes: Partial<UserWizardValues>) => void;
}

export function UserDetailsStep({
  values,
  errors,
  onChange,
}: StepProps & { errors: UserDetailsErrors }) {
  return (
    <SpaceBetween size="l">
      <Container header={<Header variant="h2">User details</Header>}>
        <FormField
          label="User name"
          constraintText={USER_NAME_CONSTRAINT}
          errorText={errors.userName}
        >
          <Input
            value={values.userName}
            ariaLabel="User name"
            onChange={({ detail }) => onChange({ userName: detail.value })}
          />
        </FormField>
      </Container>
      <Alert type="info">
        {PROGRAMMATIC_ACCESS_INFO}{' '}
        <Link external href={ACCESS_KEYS_DOCUMENTATION_URL} variant="primary" fontSize="inherit">
          Learn more
        </Link>
      </Alert>
    </SpaceBetween>
  );
}

export function PermissionsStep({
  values,
  boundaryError,
  onChange,
}: StepProps & { boundaryError?: string }) {
  return (
    <SpaceBetween size="l">
      <Container header={<Header variant="h2">Permissions options</Header>}>
        <Tiles
          columns={PERMISSIONS_OPTION_COLUMNS}
          value={values.permissionsOption}
          ariaLabel="Permissions options"
          items={PERMISSIONS_OPTIONS}
          onChange={({ detail }) =>
            onChange({ permissionsOption: detail.value as PermissionsOption })
          }
        />
      </Container>
      {values.permissionsOption === 'addUserToGroup' ? (
        <GroupPickerTable
          title="User groups"
          selectedNames={values.groupNames}
          onSelectionChange={(groupNames) => onChange({ groupNames })}
        />
      ) : (
        <PolicyPickerTable
          title="Permissions policies"
          description="Choose one or more policies to attach to your new user."
          columns={['type', 'attachedEntities']}
          selectedArns={values.policyArns}
          onSelectionChange={(policyArns) => onChange({ policyArns })}
        />
      )}
      <BoundaryChooser
        principalLabel="user"
        usesBoundary={values.usesBoundary}
        boundaryArn={values.boundaryArn}
        errorText={boundaryError}
        onChange={onChange}
      />
    </SpaceBetween>
  );
}

interface SummaryRow {
  name: string;
  type: string;
  usedAs: string;
}

function usePermissionsSummary(values: UserWizardValues): SummaryRow[] {
  const { data: policies } = usePolicies();
  const toPolicyRow = (policyArn: string, usedAs: string): SummaryRow => {
    const policy = policies?.find((candidate) => candidate.arn === policyArn);
    return {
      name: policy?.policyName ?? policyNameFromArn(policyArn),
      type: policy?.type ?? '-',
      usedAs,
    };
  };
  const boundaryArn = chosenBoundaryArn(values);
  const boundaryRows = boundaryArn ? [toPolicyRow(boundaryArn, 'Permissions boundary')] : [];
  if (values.permissionsOption === 'addUserToGroup') {
    return [
      ...values.groupNames.map((name) => ({ name, type: 'Group', usedAs: 'Permissions group' })),
      ...boundaryRows,
    ];
  }
  return [
    ...values.policyArns.map((policyArn) => toPolicyRow(policyArn, 'Permissions policy')),
    ...boundaryRows,
  ];
}

export function ReviewStep({
  values,
  tagKeyErrors,
  onChange,
}: StepProps & { tagKeyErrors: Record<number, string> }) {
  const summaryRows = usePermissionsSummary(values);
  return (
    <SpaceBetween size="l">
      <Container header={<Header variant="h2">User details</Header>}>
        <KeyValuePairs
          columns={USER_DETAIL_COLUMNS}
          items={[
            { label: 'User name', value: values.userName.trim() },
            { label: 'Console password type', value: 'None' },
            { label: 'Require password reset', value: 'No' },
          ]}
        />
      </Container>
      <Table
        variant="container"
        items={summaryRows}
        trackBy={(row) => `${row.usedAs}:${row.name}`}
        header={<Header>Permissions summary</Header>}
        columnDefinitions={[
          { id: 'name', header: 'Name', cell: (row) => row.name, isRowHeader: true },
          { id: 'type', header: 'Type', cell: (row) => row.type },
          { id: 'usedAs', header: 'Used as', cell: (row) => row.usedAs },
        ]}
        empty={<EmptyState title="No resources" description="No permissions added." />}
      />
      <Container
        header={
          <Header variant="h2" description={TAGS_DESCRIPTION}>
            Tags - <i>optional</i>
          </Header>
        }
      >
        <TagsEditor
          tags={values.tags}
          keyErrors={tagKeyErrors}
          onChange={(tags) => onChange({ tags })}
        />
      </Container>
    </SpaceBetween>
  );
}
