import Alert from '@cloudscape-design/components/alert';
import FormField from '@cloudscape-design/components/form-field';
import Multiselect, { type MultiselectProps } from '@cloudscape-design/components/multiselect';

import { RouterLink } from '../../../../components/RouterLink';
import { applicationsPaths } from '../applications-paths';
import { useResourceServers } from '../applications-queries';
import type { ResourceServer } from '../applications-types';

interface CustomScopesFieldProps {
  poolId: string;
  label: string;
  description: string;
  /** "<resource server identifier>/<scope name>". */
  selectedScopes: string[];
  onChange: (scopes: string[]) => void;
  errorText?: string;
}

export function customScopeValue(identifier: string, scopeName: string): string {
  return `${identifier}/${scopeName}`;
}

function toOptionGroups(servers: ResourceServer[]): MultiselectProps.OptionGroup[] {
  return servers
    .filter((server) => server.scopes.length > 0)
    .map((server) => ({
      label: server.name,
      description: server.identifier,
      options: server.scopes.map((scope) => ({
        value: customScopeValue(server.identifier, scope.scopeName),
        label: customScopeValue(server.identifier, scope.scopeName),
        description: scope.scopeDescription,
      })),
    }));
}

/** Scopes of a resource server that is gone stay visible, so they are not dropped unseen. */
function toUnknownScopesGroup(
  selectedScopes: string[],
  serverGroups: MultiselectProps.OptionGroup[],
): MultiselectProps.OptionGroup[] {
  const known = new Set(serverGroups.flatMap(({ options }) => options.map(({ value }) => value)));
  const unknown = selectedScopes.filter((scope) => !known.has(scope));
  if (unknown.length === 0) return [];
  return [
    { label: 'Other scopes', options: unknown.map((scope) => ({ value: scope, label: scope })) },
  ];
}

/** Picks scopes from the pool's resource servers, or points to creating one. */
export function CustomScopesField({
  poolId,
  label,
  description,
  selectedScopes,
  onChange,
  errorText,
}: CustomScopesFieldProps) {
  const { data: servers, error, isPending } = useResourceServers(poolId);
  const serverGroups = toOptionGroups(servers ?? []);
  const groups = [...serverGroups, ...toUnknownScopesGroup(selectedScopes, serverGroups)];
  const options = groups.flatMap((group) => group.options);

  if (servers && groups.length === 0) {
    return (
      <FormField label={label} description={description} errorText={errorText}>
        <Alert type="info" header="No custom scopes">
          This user pool has no resource server with custom scopes.{' '}
          <RouterLink href={applicationsPaths.createResourceServer(poolId)}>
            Create resource server
          </RouterLink>
        </Alert>
      </FormField>
    );
  }

  return (
    <FormField label={label} description={description} errorText={errorText}>
      <Multiselect
        selectedOptions={options.filter(
          (option) => option.value !== undefined && selectedScopes.includes(option.value),
        )}
        options={groups}
        placeholder="Select custom scopes"
        statusType={isPending ? 'loading' : error ? 'error' : 'finished'}
        loadingText="Loading resource servers"
        errorText={error ? `Failed to load resource servers: ${error.message}` : undefined}
        filteringType="auto"
        onChange={({ detail }) =>
          onChange(detail.selectedOptions.flatMap((option) => (option.value ? [option.value] : [])))
        }
      />
    </FormField>
  );
}
