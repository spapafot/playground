import Alert from '@cloudscape-design/components/alert';
import Checkbox from '@cloudscape-design/components/checkbox';
import ExpandableSection from '@cloudscape-design/components/expandable-section';
import FormField from '@cloudscape-design/components/form-field';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { getAccountGrantErrors } from '../acl/acl-grants';
import { AclEditor } from '../acl/AclEditor';
import { QueryGate } from '../components/QueryGate';
import { areAclsEnabled } from '../permissions/object-ownership';
import { useBucketPermissions } from '../s3-queries';
import {
  needsPublicAcknowledgement,
  type UploadAccess,
  type UploadSettingsDraft,
} from './upload-settings';

const PREDEFINED = 'predefined';
const INDIVIDUAL = 'individual';

export interface UploadSectionProps {
  draft: UploadSettingsDraft;
  onChange: (change: Partial<UploadSettingsDraft>) => void;
  isExpanded: boolean;
  onExpandedChange: (isExpanded: boolean) => void;
  /** Off until the form was submitted once. */
  showErrors: boolean;
}

type AclFieldsProps = Pick<UploadSectionProps, 'draft' | 'onChange' | 'showErrors'> & {
  ownerId: string | null;
};

function PredefinedAclFields({ draft, onChange, showErrors }: Omit<AclFieldsProps, 'ownerId'>) {
  const isUnacknowledged = showErrors && needsPublicAcknowledgement(draft);
  return (
    <SpaceBetween size="l">
      <FormField label="Predefined ACLs">
        <RadioGroup
          value={draft.access}
          ariaLabel="Predefined ACLs"
          items={[
            {
              value: 'private',
              label: 'Private (recommended)',
              description: 'Only the object owner will have read and write access.',
            },
            {
              value: 'public-read',
              label: 'Grant public-read access',
              description:
                'Anyone in the world will be able to access the specified objects. The object ' +
                'owner will have read and write access.',
            },
          ]}
          onChange={({ detail }) =>
            onChange({ access: detail.value as UploadAccess, isPublicAcknowledged: false })
          }
        />
      </FormField>
      {draft.access === 'public-read' && (
        <Alert type="warning" header="Granting public-read access is not recommended">
          <SpaceBetween size="s">
            <div>Anyone in the world will be able to access the specified objects.</div>
            <FormField
              errorText={isUnacknowledged ? 'Acknowledge the risk before you upload.' : undefined}
            >
              <Checkbox
                checked={draft.isPublicAcknowledged}
                onChange={({ detail }) => onChange({ isPublicAcknowledged: detail.checked })}
              >
                I understand the risk of granting public-read access to the specified objects.
              </Checkbox>
            </FormField>
          </SpaceBetween>
        </Alert>
      )}
    </SpaceBetween>
  );
}

function AclFields({ draft, onChange, ownerId, showErrors }: AclFieldsProps) {
  const isIndividual = draft.access === INDIVIDUAL;
  return (
    <SpaceBetween size="l">
      <FormField
        label="Access control list (ACL)"
        description="Grant basic read/write permissions to other AWS accounts."
      >
        <RadioGroup
          value={isIndividual ? INDIVIDUAL : PREDEFINED}
          ariaLabel="Access control list (ACL)"
          items={[
            { value: PREDEFINED, label: 'Choose from predefined ACLs' },
            { value: INDIVIDUAL, label: 'Specify individual ACL permissions' },
          ]}
          onChange={({ detail }) =>
            onChange({
              access: detail.value === INDIVIDUAL ? INDIVIDUAL : 'private',
              isPublicAcknowledged: false,
            })
          }
        />
      </FormField>
      {isIndividual ? (
        <FormField
          stretch
          errorText={
            showErrors && needsPublicAcknowledgement(draft)
              ? 'Acknowledge the effects of these changes before you upload.'
              : undefined
          }
        >
          <AclEditor
            resourceType="object"
            grants={draft.grants}
            ownerId={ownerId}
            onChange={(grants) => onChange({ grants })}
            accountErrors={showErrors ? getAccountGrantErrors(draft.grants) : []}
            isAcknowledged={draft.isPublicAcknowledged}
            onAcknowledgedChange={(isPublicAcknowledged) => onChange({ isPublicAcknowledged })}
          />
        </FormField>
      ) : (
        <PredefinedAclFields draft={draft} onChange={onChange} showErrors={showErrors} />
      )}
    </SpaceBetween>
  );
}

/** "Permissions" of the Upload page: the ACL of the objects, where the bucket has ACLs enabled. */
export function UploadPermissionsSection({
  bucketName,
  draft,
  onChange,
  isExpanded,
  onExpandedChange,
  showErrors,
}: UploadSectionProps & { bucketName: string }) {
  const permissions = useBucketPermissions(bucketName);
  return (
    <ExpandableSection
      variant="container"
      headerText="Permissions"
      headerDescription="Grant public access and access to other AWS accounts."
      expanded={isExpanded}
      onChange={({ detail }) => onExpandedChange(detail.expanded)}
    >
      <QueryGate query={permissions} resourceLabel="bucket permissions">
        {({ ownership, acl }) =>
          ownership.status === 'ok' && !areAclsEnabled(ownership.value) ? (
            <Alert type="info">
              This bucket has the <strong>bucket owner enforced</strong> setting applied for Object
              Ownership. Use bucket policies to control access.
            </Alert>
          ) : (
            <AclFields
              draft={draft}
              onChange={onChange}
              ownerId={acl.status === 'ok' ? acl.value.ownerId : null}
              showErrors={showErrors}
            />
          )
        }
      </QueryGate>
    </ExpandableSection>
  );
}
