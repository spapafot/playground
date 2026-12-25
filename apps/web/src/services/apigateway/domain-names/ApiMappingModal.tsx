import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { saveFailure, useLoadedState } from '../../../api/use-loaded-state';
import { ChangedElsewhereAlert } from '../../../components/ChangedElsewhereAlert';
import { FormModal } from '../../../components/FormModal';
import { EMPTY_VALUE } from '../../../config';
import { changedFields } from '../../../utils/changed-fields';
import { errorsOfEdits } from '../edit-errors';
import { useFormFlash } from '../../../shell/use-form-flash';
import {
  type ApiMappingFormValues,
  hasApiMappingErrors,
  MAPPING_PATH_CONSTRAINTS,
  validateApiMapping,
} from './domain-name-form-model';
import { formatMappingPath } from './domain-name-format';
import {
  domainNameKeys,
  type SaveMappingVariables,
  useSaveApiMapping,
} from './domain-names-queries';
import type {
  ApiMapping,
  ApiMappingChanges,
  ApiMappingInput,
  DomainNameDetail,
} from './domain-names-types';
import { MappingTargetFields } from './MappingTargetFields';

const targetOf = ({ apiId, stage }: ApiMappingInput) => ({ apiId, stage });

/** What the user changed. A stage belongs to its API, so the two go together. */
function mappingChanges(
  opened: ApiMapping,
  input: ApiMappingInput,
  stored: ApiMapping,
): ApiMappingChanges {
  const partsOf = (mapping: ApiMappingInput) => ({
    target: targetOf(mapping),
    path: mapping.path,
  });
  const { target, path } = changedFields(partsOf(opened), partsOf(input));
  return {
    ...(target && { ...target, loaded: targetOf(stored) }),
    ...(path !== undefined && { path }),
  };
}

/** Built without a capture: add or edit one API mapping. Mount it only while open. */
export function ApiMappingModal({
  domain,
  mapping,
  onDismiss,
}: {
  domain: DomainNameDetail;
  /** Absent to add a mapping. */
  mapping?: ApiMapping;
  onDismiss: () => void;
}) {
  const flash = useFormFlash('apigateway-domain-names-api-mapping-modal');
  const save = useSaveApiMapping({ kind: domain.kind, domainKey: domain.key });
  const [opened] = useState<ApiMappingFormValues>({
    apiId: mapping?.apiId ?? null,
    stage: mapping?.stage ?? null,
    path: mapping?.path ?? '',
  });
  const [values, setValues] = useState(opened);
  const { state, hasChanged, reloadAfter } = useLoadedState(
    domainNameKeys.detail(domain.kind, domain.key),
    domain,
  );
  const stored = state.mappings.find((entry) => entry.id === mapping?.id) ?? mapping;
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const otherMappings = domain.mappings.filter((entry) => entry.id !== mapping?.id);
  const validate = (typed: ApiMappingFormValues) =>
    validateApiMapping(domain.kind, typed, otherMappings);
  const errors = mapping ? errorsOfEdits(validate, opened, values) : validate(values);
  const shownErrors = hasSubmitted ? errors : {};
  const isNew = mapping === undefined;

  function submit(): void {
    setHasSubmitted(true);
    if (hasApiMappingErrors(errors)) return;
    const path = values.path.trim();
    const input = { apiId: values.apiId ?? '', stage: values.stage ?? '', path };
    const variables: SaveMappingVariables =
      mapping && stored
        ? { mappingId: mapping.id, input: mappingChanges(mapping, input, stored) }
        : { input };
    if (Object.keys(variables.input).length === 0) {
      onDismiss();
      return;
    }
    save.mutate(variables, {
      onSuccess: () => {
        const verb = isNew ? 'added' : 'updated';
        flash.reportSuccess(`Successfully ${verb} the API mapping ${formatMappingPath(path)}.`);
        onDismiss();
      },
      onError: (error) => void reloadAfter(error),
    });
  }

  return (
    <FormModal
      header={isNew ? 'Add API mapping' : 'Edit API mapping'}
      saveLabel={isNew ? 'Add API mapping' : undefined}
      saving={save.isPending}
      error={saveFailure(save.error, `Failed to ${isNew ? 'add' : 'update'} the API mapping`)}
      onSave={submit}
      onDismiss={onDismiss}
    >
      <SpaceBetween size="l">
        {hasChanged && stored && (
          <ChangedElsewhereAlert setting="The API and stage of this mapping">
            It is now stage {stored.stage || EMPTY_VALUE} of {stored.apiName ?? stored.apiId}.
            Saving again replaces it with yours.
          </ChangedElsewhereAlert>
        )}
        <MappingTargetFields
          kind={domain.kind}
          apiId={values.apiId}
          stage={values.stage}
          apiError={shownErrors.apiId}
          stageError={shownErrors.stage}
          onChange={(target) => setValues((current) => ({ ...current, ...target }))}
        />
        <FormField
          label={
            <>
              Path - <i>optional</i>
            </>
          }
          description={`Callers reach the stage at https://${domain.domainName}/<path>.`}
          constraintText={MAPPING_PATH_CONSTRAINTS[domain.kind]}
          errorText={shownErrors.path}
        >
          <Input
            value={values.path}
            ariaLabel="Path"
            invalid={shownErrors.path !== undefined}
            onChange={({ detail }) => setValues((current) => ({ ...current, path: detail.value }))}
          />
        </FormField>
      </SpaceBetween>
    </FormModal>
  );
}
