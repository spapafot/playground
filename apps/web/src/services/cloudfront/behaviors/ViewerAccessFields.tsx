import FormField from '@cloudscape-design/components/form-field';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { InfoLink } from '../../../components/InfoLink';
import { cloudFrontPaths } from '../cloudfront-paths';
import { useKeyGroups } from '../keys/key-queries';
import { KeyMultiselect } from '../keys/KeyMultiselect';
import type { BehaviorFieldsProps } from './BehaviorFields';
import { AUTHORIZATION_LABELS, type ViewerAccess } from './viewer-access';

const EVERYBODY = 'everybody';
const RESTRICTED = 'restricted';
const SIGNERS_NOTE =
  'The emulator does not check signatures for it: every viewer gets the content.';

/** The name of a key group, or its ID while the names aren't there. */
export function useKeyGroupName(): (id: string) => string {
  const { data } = useKeyGroups();
  return (id) => data?.find((group) => group.id === id)?.name || id;
}

/** Whether viewers need a signed URL or signed cookies. */
export function ViewerAccessFields({ values, errors, onChange }: BehaviorFieldsProps) {
  const { viewerAccess, trustedSigners, hasBothKinds } = values;
  const keyGroups = useKeyGroups();
  return (
    <SpaceBetween size="l">
      <FormField
        label="Restrict viewer access"
        info={<InfoLink topic="Restrict viewer access" />}
        description="If you restrict viewer access, viewers must use CloudFront signed URLs or signed cookies to access your content."
      >
        <RadioGroup
          value={viewerAccess === EVERYBODY ? EVERYBODY : RESTRICTED}
          items={[
            { value: EVERYBODY, label: 'No' },
            { value: RESTRICTED, label: 'Yes' },
          ]}
          onChange={({ detail }) =>
            onChange({ viewerAccess: detail.value === EVERYBODY ? EVERYBODY : 'key-groups' })
          }
        />
      </FormField>
      {viewerAccess !== EVERYBODY && trustedSigners.length > 0 && !hasBothKinds && (
        <FormField label="Trusted authorization type">
          <RadioGroup
            value={viewerAccess}
            items={[
              { value: 'key-groups', label: AUTHORIZATION_LABELS['key-groups'] },
              {
                value: 'signers',
                label: AUTHORIZATION_LABELS.signers,
                description: `${trustedSigners.join(', ')}. ${SIGNERS_NOTE}`,
              },
            ]}
            onChange={({ detail }) => onChange({ viewerAccess: detail.value as ViewerAccess })}
          />
        </FormField>
      )}
      {viewerAccess === 'key-groups' && (
        <KeyMultiselect
          label="Trusted key groups"
          description={
            hasBothKinds
              ? `This behavior also has a trusted signer (${trustedSigners.join(', ')}), which stays.`
              : undefined
          }
          placeholder="Choose the key groups"
          resource="key group"
          createHref={cloudFrontPaths.createKeyGroup}
          query={keyGroups}
          selectedIds={values.trustedKeyGroupIds}
          error={errors.trustedKeyGroupIds}
          onChange={(trustedKeyGroupIds) => onChange({ trustedKeyGroupIds })}
        />
      )}
    </SpaceBetween>
  );
}
