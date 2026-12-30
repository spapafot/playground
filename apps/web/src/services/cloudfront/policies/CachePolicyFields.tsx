import Alert from '@cloudscape-design/components/alert';
import Checkbox from '@cloudscape-design/components/checkbox';
import ColumnLayout from '@cloudscape-design/components/column-layout';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { InfoLink } from '../../../components/InfoLink';
import {
  CACHE_KEY_OPTIONS,
  type CachePolicyValues,
  hasSettingsWithoutCache,
} from './cache-policy-form';
import { COOKIES_PART, HEADERS_PART, QUERY_STRINGS_PART } from './name-choice';
import { NameChoiceField } from './NameChoiceField';
import { wildcardWarning } from './policy-form';
import type { PolicyFieldsProps } from './PolicyDetailsFields';

const TTL_FIELDS = [
  { field: 'minTtl', label: 'Minimum TTL', description: 'Minimum time to live in seconds.' },
  { field: 'maxTtl', label: 'Maximum TTL', description: 'Maximum time to live in seconds.' },
  { field: 'defaultTtl', label: 'Default TTL', description: 'Default time to live in seconds.' },
] as const;

const KEY_FIELDS = [
  { field: 'headers', part: HEADERS_PART },
  { field: 'queryStrings', part: QUERY_STRINGS_PART },
  { field: 'cookies', part: COOKIES_PART },
] as const;

export function CachePolicyFields({
  values,
  errors,
  onChange,
}: PolicyFieldsProps<CachePolicyValues>) {
  return (
    <SpaceBetween size="l">
      <Container
        header={
          <Header variant="h2" info={<InfoLink topic="TTL settings" />}>
            TTL settings
          </Header>
        }
      >
        <SpaceBetween size="m">
          <ColumnLayout columns={3}>
            {TTL_FIELDS.map(({ field, label, description }) => (
              <FormField
                key={field}
                label={label}
                description={description}
                errorText={errors[field]}
                stretch
              >
                <Input
                  value={values[field]}
                  inputMode="numeric"
                  onChange={({ detail }) => onChange({ [field]: detail.value })}
                />
              </FormField>
            ))}
          </ColumnLayout>
          {hasSettingsWithoutCache(values) && (
            <Alert type="info">
              With 0 for all three, CloudFront doesn&apos;t cache. The emulator takes cache key
              settings and compression formats then too, but AWS may refuse them. The managed policy
              CachingDisabled has none.
            </Alert>
          )}
        </SpaceBetween>
      </Container>
      <Container
        header={
          <Header variant="h2" info={<InfoLink topic="Cache key settings" />}>
            Cache key settings
          </Header>
        }
      >
        <SpaceBetween size="l">
          {KEY_FIELDS.map(({ field, part }) => (
            <NameChoiceField
              key={field}
              part={part}
              description={`Choose which ${part.noun} to include in the cache key.`}
              options={CACHE_KEY_OPTIONS[field]}
              values={values[field]}
              error={errors[field]}
              warning={
                field === 'cookies' ? wildcardWarning(values.cookies.names, 'cookie') : undefined
              }
              onChange={(choice) => onChange({ [field]: choice })}
            />
          ))}
        </SpaceBetween>
      </Container>
      <Container
        header={
          <Header variant="h2" info={<InfoLink topic="Compression support" />}>
            Compression support
          </Header>
        }
      >
        <SpaceBetween size="xs">
          <Checkbox
            checked={values.supportsGzip}
            onChange={({ detail }) => onChange({ supportsGzip: detail.checked })}
          >
            Gzip
          </Checkbox>
          <Checkbox
            checked={values.supportsBrotli}
            onChange={({ detail }) => onChange({ supportsBrotli: detail.checked })}
          >
            Brotli
          </Checkbox>
        </SpaceBetween>
      </Container>
    </SpaceBetween>
  );
}
