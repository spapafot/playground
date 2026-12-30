import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { InfoLink } from '../../../components/InfoLink';
import { COOKIES_PART, HEADERS_PART, QUERY_STRINGS_PART } from './name-choice';
import { NameChoiceField } from './NameChoiceField';
import {
  ORIGIN_REQUEST_OPTIONS,
  type OriginRequestPolicyValues,
} from './origin-request-policy-form';
import { wildcardWarning } from './policy-form';
import type { PolicyFieldsProps } from './PolicyDetailsFields';

const FIELDS = [
  { field: 'headers', part: HEADERS_PART },
  { field: 'queryStrings', part: QUERY_STRINGS_PART },
  { field: 'cookies', part: COOKIES_PART },
] as const;

export function OriginRequestPolicyFields({
  values,
  errors,
  onChange,
}: PolicyFieldsProps<OriginRequestPolicyValues>) {
  return (
    <Container
      header={
        <Header variant="h2" info={<InfoLink topic="Origin request settings" />}>
          Origin request settings
        </Header>
      }
    >
      <SpaceBetween size="l">
        {FIELDS.map(({ field, part }) => (
          <NameChoiceField
            key={field}
            part={part}
            description={`Choose which ${part.noun} to include in origin requests.`}
            options={ORIGIN_REQUEST_OPTIONS[field]}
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
  );
}
