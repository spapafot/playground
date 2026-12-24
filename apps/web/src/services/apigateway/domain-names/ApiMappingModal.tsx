import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { dialogFailure } from '../../../components/dialog-failure';
import { FormModal } from '../../../components/FormModal';
import { changedFields } from '../../../utils/changed-fields';
import { useFormFlash } from '../use-form-flash';
import {
  type ApiMappingFormValues,
  hasApiMappingErrors,
  MAPPING_PATH_CONSTRAINTS,
  validateApiMapping,
} from './domain-name-form-model';
import { formatMappingPath } from './domain-name-format';
import { type SaveMappingVariables, useSaveApiMapping } from './domain-names-queries';
import type { ApiMapping, ApiMappingInput, DomainNameDetail } from './domain-names-types';
import { MappingTargetFields } from './MappingTargetFields';

/** What the user changed. A stage belongs to its API, so the two go together. */
function mappingChanges(loaded: ApiMapping, input: ApiMappingInput): Partial<ApiMappingInput> {
  const partsOf = ({ apiId, stage, path }: ApiMappingInput) => ({ target: { apiId, stage }, path });
  const { target, path } = changedFields(partsOf(loaded), partsOf(input));
  return { ...target, ...(path === undefined ? {} : { path }) };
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
  const [values, setValues] = useState<ApiMappingFormValues>({
    apiId: mapping?.apiId ?? null,
    stage: mapping?.stage ?? null,
    path: mapping?.path ?? '',
  });
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const otherMappings = domain.mappings.filter((entry) => entry.id !== mapping?.id);
  const errors = validateApiMapping(domain.kind, values, otherMappings);
  const shownErrors = hasSubmitted ? errors : {};
  const isNew = mapping === undefined;

  function submit(): void {
    setHasSubmitted(true);
    if (hasApiMappingErrors(errors)) return;
    const path = values.path.trim();
    const input = { apiId: values.apiId ?? '', stage: values.stage ?? '', path };
    const variables: SaveMappingVariables = mapping
      ? { mappingId: mapping.id, input: mappingChanges(mapping, input) }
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
    });
  }

  return (
    <FormModal
      header={isNew ? 'Add API mapping' : 'Edit API mapping'}
      saveLabel={isNew ? 'Add API mapping' : undefined}
      saving={save.isPending}
      error={dialogFailure(save.error, `Failed to ${isNew ? 'add' : 'update'} the API mapping`)}
      onSave={submit}
      onDismiss={onDismiss}
    >
      <SpaceBetween size="l">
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
