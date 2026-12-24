import Input from '@cloudscape-design/components/input';
import type { TableProps } from '@cloudscape-design/components/table';
import { useQueryClient } from '@tanstack/react-query';

import { ApiError, request } from '../../../api/client';
import type { InlineEdit } from '../../../components/ResourceTable';
import { useReportError } from '../../../shell/notifications';
import { ec2QueryKeys } from '../../ec2/ec2-query-keys';
import { formatValue } from '../../ec2/ec2-format';
import { validateNameTag } from '../../ec2/security-groups/name-tag';
import { useVpcMutation } from '../vpc-mutations';
import type { VpcQueryArea } from '../vpc-query-keys';

/** A resource whose name is its Name tag. */
interface NamedResource {
  name: string | null;
}

interface NameChange {
  resourceId: string;
  name: string;
}

/** The Name column of a list, which is edited in place. The list needs useInlineNameEdit. */
export function editableNameColumn<
  Resource extends NamedResource,
>(): TableProps.ColumnDefinition<Resource> {
  return {
    id: 'name',
    header: 'Name',
    cell: (resource) => formatValue(resource.name),
    sortingField: 'name',
    minWidth: 200,
    editConfig: {
      ariaLabel: 'Name',
      editIconAriaLabel: 'editable',
      errorIconAriaLabel: 'Name error',
      validation: (_resource, value) => validateNameTag(String(value ?? '')),
      editingCell: (resource, { currentValue, setValue }) => (
        <Input
          autoFocus
          ariaLabel="Name"
          value={String(currentValue ?? resource.name ?? '')}
          onChange={({ detail }) => setValue(detail.value)}
        />
      ),
    },
  };
}

/** Saves a name edited in a list as the Name tag, and refreshes the area. */
export function useInlineNameEdit<Resource extends NamedResource>(
  area: VpcQueryArea,
  getId: (resource: Resource) => string,
): InlineEdit<Resource> {
  const queryClient = useQueryClient();
  const reportError = useReportError();
  const saveName = useVpcMutation<void, NameChange>(
    async ({ resourceId, name }) => {
      // Not the tags route: it takes the whole tag set, and would undo a change made elsewhere
      await request<void>(`/vpc/names/${encodeURIComponent(resourceId)}`, {
        method: 'PUT',
        body: { name: name.trim() },
      });
      await queryClient.invalidateQueries({ queryKey: ec2QueryKeys.tags(resourceId) });
    },
    { vpc: [area] },
  );
  return {
    submitEdit: async (resource, _column, value) => {
      // Undefined when the edit is confirmed without a change
      if (value === undefined) return;
      // The table shows the error of a name but submits it all the same. A failed submit keeps the
      // editor open.
      const nameError = validateNameTag(String(value));
      if (nameError) throw new Error(nameError);
      try {
        await saveName.mutateAsync({ resourceId: getId(resource), name: String(value) });
      } catch (error) {
        if (error instanceof ApiError) reportError(error, 'Failed to save the name');
        throw error;
      }
    },
    ariaLabels: {
      activateEditLabel: (_column, resource) => `Edit Name of ${getId(resource)}`,
      cancelEditLabel: () => 'Cancel editing Name',
      submitEditLabel: () => 'Save Name',
    },
  };
}
