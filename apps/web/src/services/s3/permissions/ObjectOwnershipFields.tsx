import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import Checkbox from '@cloudscape-design/components/checkbox';
import FormField from '@cloudscape-design/components/form-field';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Tiles from '@cloudscape-design/components/tiles';

import type { ObjectOwnership } from '../s3-types';
import { ACLS_DISABLED_OWNERSHIP } from './object-ownership';

const TILE_COLUMNS = 2;
const ACLS_DISABLED = 'acls-disabled';
const ACLS_ENABLED = 'acls-enabled';

interface ObjectOwnershipFieldsProps {
  value: ObjectOwnership;
  onChange: (value: ObjectOwnership) => void;
  /** Turning ACLs on has to be acknowledged before the form can be saved. */
  isAcknowledged: boolean;
  onAcknowledgedChange: (isAcknowledged: boolean) => void;
  /** False on a bucket whose ACLs are enabled already: there is nothing left to acknowledge. */
  needsAcknowledgement: boolean;
}

/** The "ACLs disabled" and "ACLs enabled" tiles and, with ACLs on, who owns new objects. */
export function ObjectOwnershipFields({
  value,
  onChange,
  isAcknowledged,
  onAcknowledgedChange,
  needsAcknowledgement,
}: ObjectOwnershipFieldsProps) {
  const areAclsDisabled = value === ACLS_DISABLED_OWNERSHIP;
  return (
    <SpaceBetween size="l">
      <Tiles
        value={areAclsDisabled ? ACLS_DISABLED : ACLS_ENABLED}
        columns={TILE_COLUMNS}
        ariaLabel="Object Ownership"
        items={[
          {
            value: ACLS_DISABLED,
            label: 'ACLs disabled (recommended)',
            description:
              'All objects in this bucket are owned by this account. Access to this bucket and ' +
              'its objects is specified using only policies.',
          },
          {
            value: ACLS_ENABLED,
            label: 'ACLs enabled',
            description:
              'Objects in this bucket can be owned by other AWS accounts. Access to this bucket ' +
              'and its objects can be specified using ACLs.',
          },
        ]}
        onChange={({ detail }) =>
          onChange(
            detail.value === ACLS_DISABLED ? ACLS_DISABLED_OWNERSHIP : 'BucketOwnerPreferred',
          )
        }
      />
      {areAclsDisabled ? (
        <div>
          <Box variant="awsui-key-label">Object Ownership</Box>
          <div>Bucket owner enforced</div>
        </div>
      ) : (
        <>
          {needsAcknowledgement && (
            <Alert
              type="warning"
              header="We recommend disabling ACLs, unless you need to control access for each object individually or to have the object writer own the data they upload."
            >
              <SpaceBetween size="xs">
                <span>
                  Using a bucket policy instead of ACLs to share data with users outside of your
                  account simplifies permissions management and auditing.
                </span>
                <Checkbox
                  checked={isAcknowledged}
                  onChange={({ detail }) => onAcknowledgedChange(detail.checked)}
                >
                  I acknowledge that ACLs will be restored.
                </Checkbox>
              </SpaceBetween>
            </Alert>
          )}
          <FormField label="Object Ownership">
            <RadioGroup
              value={value}
              ariaLabel="Object owner"
              items={[
                {
                  value: 'BucketOwnerPreferred',
                  label: 'Bucket owner preferred',
                  description:
                    'If new objects written to this bucket specify the ' +
                    'bucket-owner-full-control canned ACL, they are owned by the bucket owner. ' +
                    'Otherwise, they are owned by the object writer.',
                },
                {
                  value: 'ObjectWriter',
                  label: 'Object writer',
                  description: 'The object writer remains the object owner.',
                },
              ]}
              onChange={({ detail }) => onChange(detail.value as ObjectOwnership)}
            />
          </FormField>
        </>
      )}
    </SpaceBetween>
  );
}
