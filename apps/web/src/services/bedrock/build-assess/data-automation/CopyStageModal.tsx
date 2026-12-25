import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import ExpandableSection from '@cloudscape-design/components/expandable-section';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { saveFailure, useLoadedState } from '../../../../api/use-loaded-state';
import { FormModal } from '../../../../components/FormModal';
import { JsonBlock } from '../../../../components/JsonBlock';
import { useNotifications } from '../../../../shell/notifications';
import { buildAssessKeys, useCopyBlueprintStage } from '../build-assess-queries';
import type { Blueprint, BlueprintStage } from '../build-assess-types';
import { formatSchema } from './blueprint-form';
import { contentOf, findStage, otherStage, stageLabel } from './blueprint-stage';

interface CopyStageModalProps {
  blueprint: Blueprint;
  sourceStage: BlueprintStage;
  onDismiss: () => void;
  onCopied: (targetStage: BlueprintStage) => void;
}

/** Built without a capture. Says what the copy replaces. Mount it only while it is open. */
export function CopyStageModal({
  blueprint,
  sourceStage,
  onDismiss,
  onCopied,
}: CopyStageModalProps) {
  const { notify } = useNotifications();
  const copyStage = useCopyBlueprintStage();
  const loadedBlueprint = useLoadedState(buildAssessKeys.blueprint(blueprint.arn), blueprint);
  const targetStage = otherStage(sourceStage);
  const source = findStage(loadedBlueprint.state, sourceStage);
  const target = findStage(loadedBlueprint.state, targetStage);

  function copy(): void {
    if (!source) return;
    copyStage.mutate(
      {
        arn: blueprint.arn,
        sourceStage,
        targetStage,
        loaded: { source: contentOf(source), target: target ? contentOf(target) : null },
      },
      {
        onSuccess: () => {
          notify({
            type: 'success',
            content: `Blueprint ${blueprint.name} copied to the ${stageLabel(targetStage)}.`,
          });
          onCopied(targetStage);
        },
        onError: (error) => loadedBlueprint.reloadAfter(error),
      },
    );
  }

  return (
    <FormModal
      header={`Copy to the ${stageLabel(targetStage)}`}
      saveLabel="Copy"
      saving={copyStage.isPending}
      error={saveFailure(copyStage.error, 'Failed to copy the stage')}
      onSave={copy}
      onDismiss={onDismiss}
    >
      <SpaceBetween size="m">
        <Box>
          Copy the schema and the KMS key of the {stageLabel(sourceStage)} of{' '}
          <b>{blueprint.name}</b> to the {stageLabel(targetStage)}.
        </Box>
        {loadedBlueprint.hasChanged && (
          <Alert type="warning" header="The blueprint changed since you opened this dialog">
            Nothing was copied. This dialog and the page behind it show what is stored now.
          </Alert>
        )}
        {target ? (
          <Alert type="warning" header={`This replaces the ${stageLabel(targetStage)}`}>
            <SpaceBetween size="s">
              <span>
                The blueprint has a {stageLabel(targetStage)} already. Its schema and its KMS key (
                {target.kmsKeyId ?? 'none'}) are lost. You can&apos;t undo this action.
              </span>
              <ExpandableSection headerText="Schema that is replaced">
                <JsonBlock text={formatSchema(target.schema)} label="Schema that is replaced" />
              </ExpandableSection>
            </SpaceBetween>
          </Alert>
        ) : (
          <Box>
            The blueprint has no {stageLabel(targetStage)} yet, so the copy creates it. The two
            stages then change apart from each other.
          </Box>
        )}
      </SpaceBetween>
    </FormModal>
  );
}
