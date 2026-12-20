import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table from '@cloudscape-design/components/table';
import Textarea from '@cloudscape-design/components/textarea';

import { InfoLink } from '../../../components/InfoLink';
import { TagsEditor } from '../../../components/TagsEditor';
import { PolicyDocumentView } from '../components/PolicyDocumentView';
import { policyNameFromArn } from '../iam-names';
import { usePolicies } from '../iam-queries';
import { chosenBoundaryArn } from '../permissions-boundary/boundary-choice';
import {
  buildTrustPolicy,
  type RoleDetailsErrors,
  type RoleWizardValues,
  STEP_INDEX,
} from './role-wizard-model';

const ROLE_NAME_CONSTRAINT = "Maximum 64 characters. Use alphanumeric and '+=,.@-_' characters.";
const DESCRIPTION_CONSTRAINT =
  'Maximum 1000 characters. Use letters (A-Z and a-z), numbers (0-9), tabs, new lines, or any ' +
  'of the following characters: _+=,. @-/\\[{}]!#$%^*():;"\'`';
const TAGS_DESCRIPTION =
  'Tags are key-value pairs that you can add to AWS resources to help identify, organize, or ' +
  'search for resources.';

interface PolicySummaryRow {
  policyName: string;
  type: string;
  attachedAs: string;
}

interface RoleReviewStepProps {
  values: RoleWizardValues;
  errors: RoleDetailsErrors;
  tagKeyErrors: Record<number, string>;
  onChange: (changes: Partial<RoleWizardValues>) => void;
  onEdit: (stepIndex: number) => void;
}

interface PermissionsSummaryProps {
  policyArns: string[];
  inlinePolicyName: string | undefined;
  boundaryArn: string | undefined;
}

function PermissionsSummary({
  policyArns,
  inlinePolicyName,
  boundaryArn,
}: PermissionsSummaryProps) {
  const { data: policies } = usePolicies();
  if (policyArns.length === 0 && !inlinePolicyName && !boundaryArn) {
    return (
      <Box textAlign="center" fontWeight="bold">
        No permissions added
      </Box>
    );
  }
  const toRow = (policyArn: string, attachedAs: string): PolicySummaryRow => {
    const policy = policies?.find((candidate) => candidate.arn === policyArn);
    return {
      policyName: policy?.policyName ?? policyNameFromArn(policyArn),
      type: policy?.type ?? '-',
      attachedAs,
    };
  };
  const rows = [
    ...policyArns.map((policyArn) => toRow(policyArn, 'Permissions policy')),
    ...(inlinePolicyName
      ? [
          {
            policyName: inlinePolicyName,
            type: 'Customer inline',
            attachedAs: 'Permissions policy',
          },
        ]
      : []),
    ...(boundaryArn ? [toRow(boundaryArn, 'Permissions boundary')] : []),
  ];

  return (
    <Table
      variant="embedded"
      items={rows}
      trackBy={(row) => `${row.attachedAs}:${row.policyName}`}
      header={<Header variant="h3">Permissions policy summary</Header>}
      columnDefinitions={[
        {
          id: 'policyName',
          header: 'Policy name',
          cell: (row) => row.policyName,
          isRowHeader: true,
        },
        { id: 'type', header: 'Type', cell: (row) => row.type },
        { id: 'attachedAs', header: 'Attached as', cell: (row) => row.attachedAs },
      ]}
    />
  );
}

export function RoleReviewStep({
  values,
  errors,
  tagKeyErrors,
  onChange,
  onEdit,
}: RoleReviewStepProps) {
  return (
    <SpaceBetween size="l">
      <Container header={<Header variant="h2">Role details</Header>}>
        <SpaceBetween size="l">
          <FormField
            label="Role name"
            description="Enter a meaningful name to identify this role."
            constraintText={ROLE_NAME_CONSTRAINT}
            errorText={errors.roleName}
          >
            <Input
              value={values.roleName}
              ariaLabel="Role name"
              onChange={({ detail }) => onChange({ roleName: detail.value })}
            />
          </FormField>
          <FormField
            label="Description"
            description="Add a short explanation for this role."
            constraintText={DESCRIPTION_CONSTRAINT}
            errorText={errors.description}
            stretch
          >
            <Textarea
              value={values.description}
              ariaLabel="Description"
              onChange={({ detail }) =>
                onChange({ description: detail.value, isDescriptionEdited: true })
              }
            />
          </FormField>
        </SpaceBetween>
      </Container>

      <Header
        variant="h2"
        actions={
          <Button ariaLabel="Edit trust policy" onClick={() => onEdit(STEP_INDEX.trustedEntity)}>
            Edit
          </Button>
        }
      >
        Step 1: Select trusted entities
      </Header>
      <Container header={<Header variant="h3">Trust policy</Header>}>
        <PolicyDocumentView document={buildTrustPolicy(values)} label="Trust policy" />
      </Container>

      <Header
        variant="h2"
        actions={
          <Button ariaLabel="Edit permissions" onClick={() => onEdit(STEP_INDEX.permissions)}>
            Edit
          </Button>
        }
      >
        Step 2: Add permissions
      </Header>
      <Container>
        <PermissionsSummary
          policyArns={values.permissionsChoice === 'existing' ? values.policyArns : []}
          inlinePolicyName={
            values.permissionsChoice === 'inline' ? values.inlinePolicyName.trim() : undefined
          }
          boundaryArn={chosenBoundaryArn(values)}
        />
      </Container>

      <Header variant="h2">Step 3: Add tags</Header>
      <Container
        header={
          <Header variant="h3" info={<InfoLink topic="Add tags" />} description={TAGS_DESCRIPTION}>
            Add tags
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
