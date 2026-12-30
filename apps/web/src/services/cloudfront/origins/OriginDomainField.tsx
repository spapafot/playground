import Alert from '@cloudscape-design/components/alert';
import Autosuggest from '@cloudscape-design/components/autosuggest';
import Button from '@cloudscape-design/components/button';
import FormField from '@cloudscape-design/components/form-field';
import SpaceBetween from '@cloudscape-design/components/space-between';
import type { ReactNode } from 'react';

import { useOriginOptions } from '../cloudfront-queries';
import type { OriginOption, OriginOptionKind } from '../cloudfront-types';
import { domainKindOf } from './origin-form';

const KIND_LABELS: Readonly<Record<OriginOptionKind, string>> = {
  s3: 'Amazon S3',
  'load-balancer': 'Elastic Load Balancer',
  'api-gateway': 'API Gateway',
  'lambda-function-url': 'Lambda function URL',
};

export const ALL_ORIGIN_KINDS = Object.keys(KIND_LABELS) as OriginOptionKind[];

function toOption({ name, domainName }: OriginOption) {
  return { value: domainName, description: name };
}

interface OriginDomainFieldProps {
  label: string;
  info?: ReactNode;
  description?: string;
  constraintText?: string;
  placeholder: string;
  /** The resources to choose from. */
  kinds: readonly OriginOptionKind[];
  value: string;
  error?: string;
  onChange: (domainName: string) => void;
}

/**
 * The domain name of an origin, to choose from the resources of the account or to enter. Says so
 * when the emulator has nothing that could answer.
 */
export function OriginDomainField({
  label,
  info,
  description,
  constraintText,
  placeholder,
  kinds,
  value,
  error,
  onChange,
}: OriginDomainFieldProps) {
  // Always the same four queries, so that the hooks don't depend on the kinds
  const queries = {
    s3: useOriginOptions('s3', kinds.includes('s3')),
    'load-balancer': useOriginOptions('load-balancer', kinds.includes('load-balancer')),
    'api-gateway': useOriginOptions('api-gateway', kinds.includes('api-gateway')),
    'lambda-function-url': useOriginOptions(
      'lambda-function-url',
      kinds.includes('lambda-function-url'),
    ),
  };
  const shown = kinds.map((kind) => ({ kind, query: queries[kind] }));
  const isLoading = shown.some(({ query }) => query.isPending);
  const hasError = shown.some(({ query }) => query.isError);
  const domainName = value.trim();
  const website = queries.s3.data?.find(
    (option) => option.domainName === domainName,
  )?.websiteDomainName;
  const isKnown = shown.some(({ query }) =>
    query.data?.some((option) =>
      [option.domainName, option.websiteDomainName].includes(domainName),
    ),
  );
  // Only after every list was read: until then, any name could be one of them
  const isOutside =
    domainName !== '' && !error && !isKnown && !isLoading && domainKindOf(domainName) === 'other';

  return (
    <SpaceBetween size="s">
      <FormField
        label={label}
        info={info}
        description={description}
        constraintText={constraintText}
        errorText={error}
        stretch
      >
        <Autosuggest
          value={value}
          placeholder={placeholder}
          ariaLabel={label}
          enteredTextLabel={(text) => `Use: "${text}"`}
          options={shown
            .map(({ kind, query }) => ({
              label: KIND_LABELS[kind],
              options: (query.data ?? []).map(toOption),
            }))
            .filter((group) => group.options.length > 0)}
          statusType={isLoading ? 'loading' : hasError ? 'error' : 'finished'}
          loadingText="Loading origins"
          errorText="Some origins could not be loaded."
          recoveryText="Retry"
          onLoadItems={({ detail }) => {
            if (detail.samePage)
              shown.forEach(({ query }) => query.isError && void query.refetch());
          }}
          empty="No origins found"
          onChange={({ detail }) => onChange(detail.value)}
        />
      </FormField>
      {website && (
        <Alert
          type="info"
          action={
            <Button formAction="none" onClick={() => onChange(website)}>
              Use website endpoint
            </Button>
          }
        >
          This S3 bucket has static web hosting enabled. If you plan to use this distribution as a
          website, we recommend using the S3 website endpoint rather than the bucket endpoint.
        </Alert>
      )}
      {isOutside && (
        <Alert type="warning">
          No resource of the emulator has this domain name, so the distribution will answer 502. The
          emulator doesn&apos;t send requests to the internet or to a server on this machine.
        </Alert>
      )}
    </SpaceBetween>
  );
}
