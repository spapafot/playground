import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Textarea from '@cloudscape-design/components/textarea';

import { cloudFrontPaths } from '../cloudfront-paths';
import { cloudFrontKeys } from '../cloudfront-queries';
import type { NewPublicKey } from '../cloudfront-types';
import { FormPage } from '../forms/FormPage';
import { useSettingsForm } from '../forms/use-settings-form';
import { type KeyErrors, NEW_PUBLIC_KEY, validatePublicKey } from './key-form';
import { createPublicKey, KEY_CHANGE_KEYS } from './key-queries';
import { ECDSA_KEY_TYPE, keyTypeOf } from './key-type';

const KEY_ROWS = 10;

export function CreatePublicKeyPage() {
  const { values, change, errors, pageProps } = useSettingsForm<
    undefined,
    NewPublicKey,
    NewPublicKey,
    KeyErrors
  >({
    state: undefined,
    queryKey: cloudFrontKeys.publicKeyList,
    settingsOf: () => undefined,
    toValues: () => NEW_PUBLIC_KEY,
    toSettings: (current) => current,
    validate: validatePublicKey,
    save: createPublicKey,
    changedKeys: KEY_CHANGE_KEYS,
    label: 'public key',
    nameOf: ({ name }) => name,
    backPath: cloudFrontPaths.publicKeys,
  });
  const type = keyTypeOf(values.encodedKey);

  return (
    <FormPage title="Create public key" submitLabel="Create public key" {...pageProps}>
      <Container header={<Header variant="h2">Public key</Header>}>
        <SpaceBetween size="l">
          <FormField
            label="Name"
            description="Name to identify the public key."
            errorText={errors.name}
          >
            <Input value={values.name} onChange={({ detail }) => change({ name: detail.value })} />
          </FormField>
          <FormField
            label="Description - optional"
            description="Enter, update, or remove the description for this public key."
            errorText={errors.description}
          >
            <Input
              value={values.description}
              onChange={({ detail }) => change({ description: detail.value })}
            />
          </FormField>
          <FormField
            label="Key"
            description="Paste the RSA or ECDSA public key value in PEM format, including -----BEGIN PUBLIC KEY----- and -----END PUBLIC KEY-----."
            errorText={errors.encodedKey}
          >
            <Textarea
              value={values.encodedKey}
              rows={KEY_ROWS}
              spellcheck={false}
              onChange={({ detail }) => change({ encodedKey: detail.value })}
            />
          </FormField>
          <FormField
            label="Type"
            constraintText={
              type === ECDSA_KEY_TYPE &&
              'The emulator keeps an ECDSA key, but refuses every request that was signed with one. Use an RSA key to try signed URLs and cookies.'
            }
          >
            {type}
          </FormField>
        </SpaceBetween>
      </Container>
    </FormPage>
  );
}
