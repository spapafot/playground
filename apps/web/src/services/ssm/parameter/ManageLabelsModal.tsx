import AttributeEditor from '@cloudscape-design/components/attribute-editor';
import Box from '@cloudscape-design/components/box';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { dialogFailure } from '../../../components/dialog-failure';
import { FormModal } from '../../../components/FormModal';
import { useNotifications } from '../../../shell/notifications';
import { isSameValue } from '../../../utils/changed-fields';
import { useSetLabels } from '../ssm-queries';
import type { ParameterVersion } from '../ssm-types';
import { currentVersionOf, MAX_LABELS, validateLabels } from './labels';

interface ManageLabelsModalProps {
  parameterName: string;
  version: ParameterVersion;
  versions: readonly ParameterVersion[];
  onDismiss: () => void;
}

/** Built without a capture, from the steps of the AWS guide. */
export function ManageLabelsModal({
  parameterName,
  version: { version, labels: storedLabels },
  versions,
  onDismiss,
}: ManageLabelsModalProps) {
  const { notify } = useNotifications();
  const setVersionLabels = useSetLabels(parameterName);
  // A refresh must not change what the save compares with
  const [loaded] = useState(storedLabels);
  const [rows, setRows] = useState<readonly string[]>(() =>
    storedLabels.length > 0 ? storedLabels : [''],
  );
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const labels = rows.map((label) => label.trim());
  // The dialog opens with an empty row, which is no label
  const isUntouchedRow = (index: number) => labels.length === 1 && labels[index] === '';
  const errors = validateLabels(labels).map((error, index) =>
    isUntouchedRow(index) ? null : error,
  );

  function save(): void {
    setHasSubmitted(true);
    if (errors.some((error) => error !== null)) return;
    const edited = labels.filter((label) => label !== '');
    if (isSameValue(edited, loaded)) {
      onDismiss();
      return;
    }
    setVersionLabels.mutate(
      { version, labels: edited, loaded },
      {
        onSuccess: () => {
          notify({ type: 'success', content: `The labels of version ${version} were saved.` });
          onDismiss();
        },
      },
    );
  }

  return (
    <FormModal
      header={`Manage labels of version ${version}`}
      saving={setVersionLabels.isPending}
      error={dialogFailure(setVersionLabels.error, 'Failed to save the labels')}
      onSave={save}
      onDismiss={onDismiss}
    >
      <SpaceBetween size="m">
        <Box variant="p">
          A label is on one version at a time. A label that you add here leaves the version that has
          it now.
        </Box>
        <AttributeEditor
          items={rows}
          addButtonText="Add new label"
          removeButtonText="Remove"
          removeButtonAriaLabel={(label) => `Remove ${label.trim() || 'the empty label'}`}
          disableAddButton={rows.length >= MAX_LABELS}
          additionalInfo={`A version can have up to ${MAX_LABELS} labels.`}
          empty="This version has no labels."
          definition={[
            {
              label: 'Label',
              control: (label, index) => (
                <Input
                  value={label}
                  placeholder="Enter a label"
                  onChange={({ detail }) =>
                    setRows(rows.map((row, rowIndex) => (rowIndex === index ? detail.value : row)))
                  }
                />
              ),
              errorText: (_label, index) => (hasSubmitted ? errors[index] : null),
              constraintText: (label) => {
                const otherVersion = currentVersionOf(label.trim(), version, versions);
                return otherVersion === undefined
                  ? undefined
                  : `Moves from version ${otherVersion}.`;
              },
            },
          ]}
          onAddButtonClick={() => setRows([...rows, ''])}
          onRemoveButtonClick={({ detail }) =>
            setRows(rows.filter((_row, index) => index !== detail.itemIndex))
          }
        />
      </SpaceBetween>
    </FormModal>
  );
}
