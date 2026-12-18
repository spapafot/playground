import Alert from '@cloudscape-design/components/alert';
import Checkbox from '@cloudscape-design/components/checkbox';
import Container from '@cloudscape-design/components/container';
import ExpandableSection from '@cloudscape-design/components/expandable-section';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Link from '@cloudscape-design/components/link';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Tiles from '@cloudscape-design/components/tiles';

import {
  isImportableSpec,
  KEY_USAGE_OPTIONS,
  type KeyOrigin,
  keySpecsFor,
  type KeyType,
} from '../key-specs';
import { type ConfigureErrors, type CreateKeyValues, keySpecOf } from './create-key-model';

const KEY_TYPE_HELP_URL =
  'https://docs.aws.amazon.com/kms/latest/developerguide/symm-asymm-choose-key-spec.html';
const KEY_USAGE_HELP_URL =
  'https://docs.aws.amazon.com/kms/latest/developerguide/symm-asymm-choose-key-usage.html';
const ORIGIN_HELP_URL =
  'https://docs.aws.amazon.com/kms/latest/developerguide/create-keys.html#key-origin';
const IMPORT_HELP_URL = 'https://docs.aws.amazon.com/kms/latest/developerguide/importing-keys.html';
const REGIONALITY_HELP_URL =
  'https://docs.aws.amazon.com/kms/latest/developerguide/multi-region-keys-overview.html';
// The captured tiles sit two to a row
const TILE_COLUMNS = 2;

function HelpMeChoose({ href, ariaLabel }: { href: string; ariaLabel: string }) {
  return (
    <Link external href={href} ariaLabel={ariaLabel}>
      Help me choose
    </Link>
  );
}

// Multi-Region keys are left out: their replicas live in other Regions (docs/screens/kms.md)
const NO_CHANGE = () => undefined;

interface ConfigureKeyStepProps {
  values: CreateKeyValues;
  /** Null until the user tries to leave the step. */
  errors: ConfigureErrors | null;
  onChange: (changes: Partial<CreateKeyValues>) => void;
}

/** Captured step 1, less the CloudHSM and external key store origins and Multi-Region. */
export function ConfigureKeyStep({ values, errors, onChange }: ConfigureKeyStepProps) {
  const keySpecs = keySpecsFor(values.keyType, values.keyUsage);
  const keySpec = keySpecOf(values);
  // The console offers External only where KMS can import the spec's key material
  const canImport = keySpec === null || isImportableSpec(keySpec);

  function changeKeyType(keyType: KeyType): void {
    // The console selects no usage when Asymmetric is picked, as captured
    onChange({
      keyType,
      keyUsage: keyType === 'symmetric' ? 'ENCRYPT_DECRYPT' : null,
      keySpec: null,
    });
  }

  function changeKeyUsage(keyUsage: string): void {
    onChange({ keyUsage, keySpec: keySpecsFor(values.keyType, keyUsage)[0] ?? null });
  }

  return (
    <SpaceBetween size="l">
      <Container
        header={
          <Header
            variant="h2"
            info={
              <HelpMeChoose
                href={KEY_TYPE_HELP_URL}
                ariaLabel="Help me choose an AWS key type, opens in a new tab"
              />
            }
          >
            Key type
          </Header>
        }
      >
        <Tiles
          value={values.keyType}
          onChange={({ detail }) => changeKeyType(detail.value as KeyType)}
          ariaLabel="Key type"
          columns={TILE_COLUMNS}
          items={[
            {
              value: 'symmetric',
              label: 'Symmetric',
              description:
                'A single key used for encrypting and decrypting data or generating and verifying HMAC codes',
            },
            {
              value: 'asymmetric',
              label: 'Asymmetric',
              description:
                'A public and private key pair used for encrypting and decrypting data, signing and verifying messages, or deriving shared secrets',
            },
          ]}
        />
      </Container>
      <Container
        header={
          <Header
            variant="h2"
            info={
              <HelpMeChoose
                href={KEY_USAGE_HELP_URL}
                ariaLabel="Help me choose the key usage, opens in a new tab"
              />
            }
          >
            Key usage
          </Header>
        }
      >
        <FormField errorText={errors?.keyUsage ?? undefined} stretch>
          <Tiles
            value={values.keyUsage}
            onChange={({ detail }) => changeKeyUsage(detail.value)}
            ariaLabel="Key usage"
            columns={TILE_COLUMNS}
            items={KEY_USAGE_OPTIONS[values.keyType].map((option) => ({ ...option }))}
          />
        </FormField>
      </Container>
      {keySpecs.length > 0 && (
        <Container
          header={
            <Header
              variant="h2"
              info={
                <HelpMeChoose
                  href={KEY_TYPE_HELP_URL}
                  ariaLabel="Help me choose a key spec, opens in a new tab"
                />
              }
            >
              Key spec
            </Header>
          }
        >
          <FormField errorText={errors?.keySpec ?? undefined}>
            <RadioGroup
              value={values.keySpec}
              onChange={({ detail }) => onChange({ keySpec: detail.value })}
              ariaLabel="Key spec"
              items={keySpecs.map((spec) => ({ value: spec, label: spec }))}
            />
          </FormField>
        </Container>
      )}
      <ExpandableSection
        variant="container"
        headerText="Advanced options"
        defaultExpanded={values.origin === 'EXTERNAL'}
      >
        <SpaceBetween size="l">
          <FormField
            label="Key material origin"
            description={
              <>
                Key material origin is a KMS key property that represents the source of the key
                material when creating the KMS key.{' '}
                <HelpMeChoose
                  href={ORIGIN_HELP_URL}
                  ariaLabel="Help me choose key material origin, opens in a new tab"
                />
              </>
            }
            errorText={errors?.origin ?? undefined}
            stretch
          >
            <SpaceBetween size="s">
              <Tiles
                value={values.origin}
                onChange={({ detail }) => onChange({ origin: detail.value as KeyOrigin })}
                ariaLabel="Key material origin"
                columns={TILE_COLUMNS}
                items={[
                  {
                    value: 'AWS_KMS',
                    label: (
                      <span>
                        KMS - <i>recommended</i>
                      </span>
                    ),
                    description: 'AWS KMS creates and manages the key material for the KMS key.',
                  },
                  {
                    value: 'EXTERNAL',
                    label: 'External (Import Key material)',
                    description: 'You create and import the key material for the KMS key.',
                    disabled: !canImport && values.origin !== 'EXTERNAL',
                  },
                ]}
              />
              {values.origin === 'EXTERNAL' && (
                <Alert type="warning">
                  <SpaceBetween size="xs">
                    <span>
                      When you use imported key material, you remain responsible for the key
                      material while allowing AWS KMS to use a copy of it. The key cannot be used
                      until you import its key material.{' '}
                      <Link external href={IMPORT_HELP_URL}>
                        Learn more
                      </Link>
                    </span>
                    <Checkbox
                      checked={values.importAcknowledged}
                      onChange={({ detail }) => onChange({ importAcknowledged: detail.checked })}
                    >
                      I understand the security, availability, and durability implications of using
                      an imported key.
                    </Checkbox>
                  </SpaceBetween>
                </Alert>
              )}
            </SpaceBetween>
          </FormField>
          <FormField
            label="Regionality"
            description={
              <>
                Create your KMS key in a single AWS Region (default) or create a KMS key that you
                can replicate into multiple AWS Regions.{' '}
                <HelpMeChoose
                  href={REGIONALITY_HELP_URL}
                  ariaLabel="Help me choose multi region keys in AWS KMS, opens in a new tab"
                />
              </>
            }
          >
            <RadioGroup
              value="single"
              onChange={NO_CHANGE}
              ariaLabel="Regionality"
              items={[
                {
                  value: 'single',
                  label: 'Single-Region key',
                  description: 'Never allow this key to be replicated into other Regions',
                },
              ]}
            />
          </FormField>
        </SpaceBetween>
      </ExpandableSection>
    </SpaceBetween>
  );
}
