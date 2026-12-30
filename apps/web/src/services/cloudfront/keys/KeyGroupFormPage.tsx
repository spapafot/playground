import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useParams } from 'react-router-dom';

import { cloudFrontPaths } from '../cloudfront-paths';
import { cloudFrontKeys } from '../cloudfront-queries';
import type { KeyGroupDetail, KeyGroupSettings } from '../cloudfront-types';
import { FormPage } from '../forms/FormPage';
import { LoadedResource } from '../forms/LoadedResource';
import { useSettingsForm } from '../forms/use-settings-form';
import {
  describeKeyGroup,
  type KeyErrors,
  MAX_KEYS_IN_GROUP,
  reapplyKeyGroup,
  toKeyGroupValues,
  validateKeyGroup,
} from './key-form';
import {
  createKeyGroup,
  KEY_CHANGE_KEYS,
  updateKeyGroup,
  useKeyGroup,
  usePublicKeys,
} from './key-queries';
import { KeyMultiselect } from './KeyMultiselect';

/** Without a key group, a form for a new one. */
function KeyGroupForm({ keyGroup }: { keyGroup?: KeyGroupDetail }) {
  const id = keyGroup?.id ?? '';
  const publicKeys = usePublicKeys();
  const keyName = (keyId: string) =>
    publicKeys.data?.find((key) => key.id === keyId)?.name || keyId;
  const { values, change, errors, isNew, pageProps } = useSettingsForm<
    KeyGroupDetail | undefined,
    KeyGroupSettings,
    KeyGroupSettings,
    KeyErrors
  >({
    state: keyGroup,
    queryKey: cloudFrontKeys.keyGroup(id),
    settingsOf: (state) =>
      state && {
        name: state.name,
        description: state.description,
        publicKeyIds: state.publicKeyIds,
      },
    toValues: toKeyGroupValues,
    toSettings: (current) => current,
    validate: validateKeyGroup,
    save: (settings, loaded) =>
      loaded ? updateKeyGroup(id, { ...settings, loaded }) : createKeyGroup(settings),
    changedKeys: KEY_CHANGE_KEYS,
    label: 'key group',
    nameOf: ({ name }) => name,
    backPath: keyGroup ? cloudFrontPaths.keyGroup(id) : cloudFrontPaths.keyGroups,
    reapply: reapplyKeyGroup,
    describe: (shown) => describeKeyGroup(shown, keyName),
  });

  return (
    <FormPage
      title={isNew ? 'Create key group' : 'Edit key group'}
      submitLabel={isNew ? 'Create key group' : 'Save changes'}
      {...pageProps}
    >
      <Container header={<Header variant="h2">Key group</Header>}>
        <SpaceBetween size="l">
          <FormField
            label="Name"
            description="Enter a name for this key group."
            errorText={errors.name}
          >
            <Input value={values.name} onChange={({ detail }) => change({ name: detail.value })} />
          </FormField>
          <FormField
            label={
              <span>
                Description - <i>optional</i>
              </span>
            }
            description="Enter a description for this key group."
            errorText={errors.description}
          >
            <Input
              value={values.description}
              onChange={({ detail }) => change({ description: detail.value })}
            />
          </FormField>
          <KeyMultiselect
            label="Public keys"
            description={`Choose from 1 to ${MAX_KEYS_IN_GROUP} public keys to add to this key group.`}
            placeholder="Choose keys"
            resource="public key"
            createHref={cloudFrontPaths.createPublicKey}
            query={publicKeys}
            selectedIds={values.publicKeyIds}
            error={errors.publicKeyIds}
            onChange={(publicKeyIds) => change({ publicKeyIds })}
          />
        </SpaceBetween>
      </Container>
    </FormPage>
  );
}

export function CreateKeyGroupPage() {
  return <KeyGroupForm />;
}

/** Built without a capture. */
export function EditKeyGroupPage() {
  const { keyGroupId = '' } = useParams();
  return (
    <LoadedResource
      query={useKeyGroup(keyGroupId)}
      label="key group"
      id={keyGroupId}
      backHref={cloudFrontPaths.keyGroups}
      backText="View all key groups"
      isForm
    >
      {(keyGroup) => <KeyGroupForm keyGroup={keyGroup} />}
    </LoadedResource>
  );
}
