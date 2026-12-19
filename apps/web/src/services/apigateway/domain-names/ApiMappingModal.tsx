import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import Modal from '@cloudscape-design/components/modal';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { useNotifications, useReportError } from '../../../shell/notifications';
import {
  type ApiMappingFormValues,
  hasApiMappingErrors,
  MAPPING_PATH_CONSTRAINTS,
  validateApiMapping,
} from './domain-name-form-model';
import { formatMappingPath } from './domain-name-format';
import { useSaveApiMapping } from './domain-names-queries';
import type { ApiMapping, DomainNameDetail } from './domain-names-types';
import { MappingTargetFields } from './MappingTargetFields';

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
  const { notify } = useNotifications();
  const reportError = useReportError();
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
    save.mutate(
      {
        mappingId: mapping?.id,
        input: { apiId: values.apiId ?? '', stage: values.stage ?? '', path },
      },
      {
        onSuccess: () => {
          const verb = isNew ? 'added' : 'updated';
          notify({
            type: 'success',
            content: `Successfully ${verb} the API mapping ${formatMappingPath(path)}.`,
          });
          onDismiss();
        },
        onError: (error) =>
          reportError(error, `Failed to ${isNew ? 'add' : 'update'} the API mapping`),
      },
    );
  }

  return (
    <Modal
      visible
      header={isNew ? 'Add API mapping' : 'Edit API mapping'}
      closeAriaLabel="Close dialog"
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" onClick={onDismiss}>
              Cancel
            </Button>
            <Button variant="primary" loading={save.isPending} onClick={submit}>
              {isNew ? 'Add API mapping' : 'Save changes'}
            </Button>
          </SpaceBetween>
        </Box>
      }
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
    </Modal>
  );
}
