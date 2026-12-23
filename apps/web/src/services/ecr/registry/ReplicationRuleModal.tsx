import AttributeEditor from '@cloudscape-design/components/attribute-editor';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import Modal from '@cloudscape-design/components/modal';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { useNotifications, useReportError } from '../../../shell/notifications';
import { ChangedElsewhereAlert } from '../ChangedElsewhereAlert';
import { useLoadedState } from '../use-loaded-state';
import { validateDraft } from './filter-list';
import { FilterListField } from './FilterListField';
import {
  registryKeys,
  useSaveReplicationRules,
  type Replication,
  type ReplicationDestination,
} from './registry-queries';
import {
  DESTINATION_REGION_OPTIONS,
  findRule,
  isRuleValid,
  MAX_DESTINATIONS,
  PREFIX_FILTER_RULES,
  toReplicationRule,
  toRuleValues,
  validateDestinations,
} from './replication-model';

interface ReplicationRuleModalProps {
  replication: Replication;
  /** The place of the rule to edit, or null for a new one. */
  ruleIndex: number | null;
  onDismiss: () => void;
}

/** Built without a capture. Mount it only while it is open. */
export function ReplicationRuleModal({
  replication,
  ruleIndex: openedIndex,
  onDismiss,
}: ReplicationRuleModalProps) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const saveRules = useSaveReplicationRules();
  const { registryId: ownRegistryId } = replication;
  const [openedRule] = useState(() =>
    openedIndex === null ? null : (replication.rules[openedIndex] ?? null),
  );
  const {
    state: { rules },
    hasChanged,
    reloadAfter,
  } = useLoadedState(registryKeys.replication, replication);
  // The rule can have moved, or be gone, in the rules that a change elsewhere brought
  const ruleIndex = openedRule ? findRule(rules, openedRule, openedIndex ?? 0) : -1;
  const isNew = ruleIndex < 0;
  const [values, setValues] = useState(() => toRuleValues(openedRule, ownRegistryId));
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const destinationErrors = hasSubmitted
    ? validateDestinations(values.destinations, ownRegistryId)
    : [];

  function changeDestination(index: number, changes: Partial<ReplicationDestination>): void {
    setValues((current) => ({
      ...current,
      destinations: current.destinations.map((destination, position) =>
        position === index ? { ...destination, ...changes } : destination,
      ),
    }));
  }

  function save(): void {
    setHasSubmitted(true);
    if (!isRuleValid(values, ownRegistryId)) return;
    const rule = toReplicationRule(values);
    const nextRules = isNew
      ? [...rules, rule]
      : rules.map((existing, index) => (index === ruleIndex ? rule : existing));
    const input = { rules: nextRules, loaded: rules };
    saveRules.mutate(input, {
      onSuccess: () => {
        notify({
          type: 'success',
          content: `Successfully ${isNew ? 'created' : 'updated'} the replication rule.`,
        });
        onDismiss();
      },
      onError: (error) => {
        if (!reloadAfter(error)) reportError(error, 'Failed to save replication rule');
      },
    });
  }

  return (
    <Modal
      visible
      size="large"
      header={isNew ? 'Create replication rule' : `Edit replication rule ${ruleIndex + 1}`}
      closeAriaLabel="Close dialog"
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" onClick={onDismiss}>
              Cancel
            </Button>
            <Button variant="primary" loading={saveRules.isPending} onClick={save}>
              {isNew ? 'Create rule' : 'Save'}
            </Button>
          </SpaceBetween>
        </Box>
      }
    >
      <SpaceBetween size="l">
        {hasChanged && (
          <ChangedElsewhereAlert setting="The replication rules">
            {openedRule && isNew
              ? 'The rule is no longer there, or was changed too, so saving creates a new one.'
              : 'Save again to add your change to the new rules.'}
          </ChangedElsewhereAlert>
        )}
        <FormField
          label="Destination registries"
          description="Each new image is copied to these Regions. Enter another account ID to copy it to that account's registry."
          stretch
        >
          <AttributeEditor<ReplicationDestination>
            items={values.destinations}
            addButtonText="Add destination"
            isItemRemovable={() => values.destinations.length > 1}
            removeButtonText="Remove"
            removeButtonAriaLabel={(destination) =>
              `Remove destination ${destination.region}`.trimEnd()
            }
            disableAddButton={values.destinations.length >= MAX_DESTINATIONS}
            empty="No destinations."
            onAddButtonClick={() =>
              setValues((current) => ({
                ...current,
                destinations: [...current.destinations, { region: '', registryId: ownRegistryId }],
              }))
            }
            onRemoveButtonClick={({ detail }) =>
              setValues((current) => ({
                ...current,
                destinations: current.destinations.filter((_, index) => index !== detail.itemIndex),
              }))
            }
            definition={[
              {
                label: 'Destination Region',
                errorText: (_destination, index) => destinationErrors[index]?.region ?? undefined,
                control: (destination, index) => (
                  <Select
                    ariaLabel={`Destination Region ${index + 1}`}
                    placeholder="Choose a Region"
                    filteringType="auto"
                    options={DESTINATION_REGION_OPTIONS}
                    selectedOption={
                      DESTINATION_REGION_OPTIONS.find(
                        ({ value }) => value === destination.region,
                      ) ?? null
                    }
                    onChange={({ detail }) =>
                      changeDestination(index, { region: detail.selectedOption.value ?? '' })
                    }
                  />
                ),
              },
              {
                label: 'Account ID',
                errorText: (_destination, index) =>
                  destinationErrors[index]?.registryId ?? undefined,
                control: (destination, index) => (
                  <Input
                    ariaLabel={`Account ID ${index + 1}`}
                    inputMode="numeric"
                    value={destination.registryId}
                    onChange={({ detail }) =>
                      changeDestination(index, { registryId: detail.value })
                    }
                  />
                ),
              },
            ]}
          />
        </FormField>
        <FilterListField
          label="Repository filters - optional"
          description="Only repositories whose name starts with a filter are replicated. Without a filter every repository is."
          constraintText="For example, prod matches prod-web and prod/api."
          value={values.prefixes}
          rules={PREFIX_FILTER_RULES}
          submitError={hasSubmitted ? validateDraft(values.prefixes, PREFIX_FILTER_RULES) : null}
          onChange={(prefixes) => setValues((current) => ({ ...current, prefixes }))}
        />
      </SpaceBetween>
    </Modal>
  );
}
