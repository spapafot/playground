import Button from '@cloudscape-design/components/button';
import type { UseQueryResult } from '@tanstack/react-query';

import type { ApiError } from '../../../api/client';
import { ValueSelect } from '../components/ValueSelect';
import type { Scope, WafResource } from '../waf-types';

interface SetSelectProps {
  label: string;
  placeholder: string;
  /** In lower case and plural, for example "IP sets". */
  resourceLabel: string;
  query: UseQueryResult<readonly WafResource[], ApiError>;
  /** Rules can only use what is in the scope of their web ACL. */
  scope: Scope;
  arn: string;
  errorText: string | undefined;
  onChange: (arn: string) => void;
}

/** Chooses an IP set, regex pattern set or rule group by its ARN. */
export function SetSelect({
  label,
  placeholder,
  resourceLabel,
  query,
  scope,
  arn,
  errorText,
  onChange,
}: SetSelectProps) {
  const options = (query.data ?? [])
    .filter((resource) => resource.scope === scope)
    .map((resource) => ({
      value: resource.arn,
      label: resource.name,
      description: resource.description ?? undefined,
    }))
    .sort((first, second) => first.label.localeCompare(second.label));
  return (
    <ValueSelect
      label={label}
      value={arn}
      options={options}
      placeholder={placeholder}
      hasSearch
      errorText={
        query.error ? `Failed to load the ${resourceLabel}: ${query.error.message}` : errorText
      }
      statusType={query.isPending ? 'loading' : 'finished'}
      loadingText={`Loading ${resourceLabel}`}
      empty={`No ${resourceLabel}`}
      secondaryControl={
        <Button
          iconName="refresh"
          formAction="none"
          ariaLabel={`Refresh ${resourceLabel}`}
          loading={query.isFetching && !query.isPending}
          onClick={() => void query.refetch()}
        />
      }
      onChange={onChange}
    />
  );
}
