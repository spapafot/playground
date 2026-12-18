import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs, {
  type KeyValuePairsProps,
} from '@cloudscape-design/components/key-value-pairs';
import Link from '@cloudscape-design/components/link';

import { SYMMETRIC_KEY_SPEC } from '../key-specs';
import { formatKeyType, formatKeyUsage, formatOrigin, formatText } from '../kms-format';
import type { KeySummary } from '../kms-types';

const KEY_SPEC_HELP_URL =
  'https://docs.aws.amazon.com/kms/latest/developerguide/symm-asymm-choose-key-spec.html';

/**
 * The algorithm lists of asymmetric and HMAC keys (built without a capture, in the captured title
 * case). The captured symmetric encryption key shows none.
 */
function algorithmItems(key: KeySummary): KeyValuePairsProps.Item[] {
  if (key.keySpec === SYMMETRIC_KEY_SPEC) return [];
  const lists: Array<[string, string[]]> = [
    ['Encryption Algorithms', key.encryptionAlgorithms],
    ['Signing Algorithms', key.signingAlgorithms],
    ['MAC Algorithms', key.macAlgorithms],
    ['Key Agreement Algorithms', key.keyAgreementAlgorithms],
    ['Encapsulation Algorithms', key.encapsulationAlgorithms],
  ];
  return lists
    .filter(([, algorithms]) => algorithms.length > 0)
    .map(([label, algorithms]) => ({
      label,
      value: (
        <>
          {algorithms.map((algorithm) => (
            <div key={algorithm}>{algorithm}</div>
          ))}
        </>
      ),
    }));
}

/** Captured on the aws/sns key; the console writes these labels in title case. */
export function CryptographicConfigurationTab({ keySummary }: { keySummary: KeySummary }) {
  return (
    <Container header={<Header variant="h2">Cryptographic configuration</Header>}>
      <KeyValuePairs
        columns={4}
        items={[
          { label: 'Key Type', value: formatKeyType(keySummary.keySpec) },
          { label: 'Origin', value: formatOrigin(keySummary.origin) },
          {
            label: 'Key Spec',
            info: (
              <Link
                variant="info"
                external
                href={KEY_SPEC_HELP_URL}
                ariaLabel="Information about key spec types, opens in a new tab"
              >
                Info
              </Link>
            ),
            value: formatText(keySummary.keySpec),
          },
          { label: 'Key Usage', value: formatKeyUsage(keySummary.keyUsage) },
          ...algorithmItems(keySummary),
        ]}
      />
    </Container>
  );
}
