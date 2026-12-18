import Alert from '@cloudscape-design/components/alert';
import Checkbox from '@cloudscape-design/components/checkbox';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { InfoLink } from '../../../components/InfoLink';
import { EncryptionFields } from '../encryption/EncryptionFields';
import { ObjectOwnershipFields } from '../permissions/ObjectOwnershipFields';
import { blocksAllPublicAccess } from '../permissions/public-access-settings';
import { PublicAccessFields } from '../permissions/PublicAccessFields';
import { DEFAULT_ENCRYPTION_DESCRIPTION } from '../properties/property-descriptions';
import { type BucketDraft, needsPublicAccessAcknowledgement } from './bucket-draft';

interface DraftSectionProps {
  draft: BucketDraft;
  onChange: (change: Partial<BucketDraft>) => void;
  /** Off until the form was submitted once. */
  showErrors: boolean;
}

export function ObjectOwnershipSection({ draft, onChange }: Omit<DraftSectionProps, 'showErrors'>) {
  return (
    <Container
      header={
        <Header
          variant="h2"
          info={<InfoLink topic="Object Ownership" />}
          description={
            'Control ownership of objects written to this bucket from other AWS accounts and ' +
            'the use of access control lists (ACLs). Object ownership determines who can ' +
            'specify access to objects.'
          }
        >
          Object Ownership
        </Header>
      }
    >
      <ObjectOwnershipFields
        value={draft.ownership}
        onChange={(ownership) => onChange({ ownership })}
      />
    </Container>
  );
}

export function BlockPublicAccessSection({ draft, onChange, showErrors }: DraftSectionProps) {
  return (
    <Container
      header={
        <Header
          variant="h2"
          description={
            'Public access is granted to buckets and objects through access control lists ' +
            '(ACLs), bucket policies, access point policies, or all. In order to ensure that ' +
            'public access to this bucket and its objects is blocked, turn on Block all public ' +
            'access. These settings apply only to this bucket and its access points. AWS ' +
            'recommends that you turn on Block all public access, but before applying any of ' +
            'these settings, ensure that your applications will work correctly without public ' +
            'access. If you require some level of public access to this bucket or objects ' +
            'within, you can customize the individual settings below to suit your specific ' +
            'storage use cases.'
          }
        >
          Block Public Access settings for this bucket
        </Header>
      }
    >
      <SpaceBetween size="l">
        <PublicAccessFields
          value={draft.publicAccessBlock}
          onChange={(publicAccessBlock) => onChange({ publicAccessBlock })}
        />
        {!blocksAllPublicAccess(draft.publicAccessBlock) && (
          <Alert
            type="warning"
            header="Turning off block all public access might result in this bucket and the objects within becoming public"
          >
            <SpaceBetween size="s">
              <div>
                AWS recommends that you turn on block all public access, unless public access is
                required for specific and verified use cases such as static website hosting.
              </div>
              <FormField
                errorText={
                  showErrors && needsPublicAccessAcknowledgement(draft)
                    ? 'Acknowledge the settings before you create the bucket.'
                    : undefined
                }
              >
                <Checkbox
                  checked={draft.isPublicAccessAcknowledged}
                  onChange={({ detail }) =>
                    onChange({ isPublicAccessAcknowledged: detail.checked })
                  }
                >
                  I acknowledge that the current settings might result in this bucket and the
                  objects within becoming public.
                </Checkbox>
              </FormField>
            </SpaceBetween>
          </Alert>
        )}
      </SpaceBetween>
    </Container>
  );
}

export function DefaultEncryptionSection({ draft, onChange, showErrors }: DraftSectionProps) {
  return (
    <Container
      header={
        <Header
          variant="h2"
          info={<InfoLink topic="Default encryption" />}
          description={DEFAULT_ENCRYPTION_DESCRIPTION}
        >
          Default encryption
        </Header>
      }
    >
      <EncryptionFields
        value={draft.encryption}
        onChange={(encryption) => onChange({ encryption })}
        showErrors={showErrors}
      />
    </Container>
  );
}
