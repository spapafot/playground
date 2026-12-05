import Container from '@cloudscape-design/components/container';
import ExpandableSection from '@cloudscape-design/components/expandable-section';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Link from '@cloudscape-design/components/link';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Tiles from '@cloudscape-design/components/tiles';

const KEY_TYPE_HELP_URL =
  'https://docs.aws.amazon.com/kms/latest/developerguide/symm-asymm-choose-key-spec.html';
const KEY_USAGE_HELP_URL =
  'https://docs.aws.amazon.com/kms/latest/developerguide/symm-asymm-choose-key-usage.html';
const ORIGIN_HELP_URL =
  'https://docs.aws.amazon.com/kms/latest/developerguide/create-keys.html#key-origin';
const REGIONALITY_HELP_URL =
  'https://docs.aws.amazon.com/kms/latest/developerguide/multi-region-keys-overview.html';
// The captured tiles sit two to a row; Playground keeps that width with one tile
const TILE_COLUMNS = 2;

function HelpMeChoose({ href, ariaLabel }: { href: string; ariaLabel: string }) {
  return (
    <Link external href={href} ariaLabel={ariaLabel}>
      Help me choose
    </Link>
  );
}

// The console's other choices (Asymmetric, Generate and verify MAC, the other origins and
// Multi-Region) are left out of Playground's default create path: see docs/screens/kms.md
const NO_CHANGE = () => undefined;

/** Captured step 1, with only the options Playground offers. */
export function ConfigureKeyStep() {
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
          value="symmetric"
          onChange={NO_CHANGE}
          ariaLabel="Key type"
          columns={TILE_COLUMNS}
          items={[
            {
              value: 'symmetric',
              label: 'Symmetric',
              description:
                'A single key used for encrypting and decrypting data or generating and verifying HMAC codes',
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
        <Tiles
          value="ENCRYPT_DECRYPT"
          onChange={NO_CHANGE}
          ariaLabel="Key usage"
          columns={TILE_COLUMNS}
          items={[
            {
              value: 'ENCRYPT_DECRYPT',
              label: 'Encrypt and decrypt',
              description: 'Use the key only to encrypt and decrypt data.',
            },
          ]}
        />
      </Container>
      <ExpandableSection variant="container" headerText="Advanced options">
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
          >
            <Tiles
              value="AWS_KMS"
              onChange={NO_CHANGE}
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
              ]}
            />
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
