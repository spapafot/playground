import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Input from '@cloudscape-design/components/input';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import Modal from '@cloudscape-design/components/modal';
import Multiselect, { type MultiselectProps } from '@cloudscape-design/components/multiselect';
import Select, { type SelectProps } from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import StatusIndicator from '@cloudscape-design/components/status-indicator';
import { useId, useMemo, useState } from 'react';

import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { useModelOptions } from '../bedrock-queries';
import type { FoundationModel, SystemInferenceProfile } from '../bedrock-types';
import {
  DEFAULT_PROVIDER,
  formatModality,
  matchesModelSearch,
  type ModelSelection,
  ON_DEMAND_OPTION,
  profilesForModel,
  providerInitials,
  supportsOnDemand,
  toModelSelection,
} from './model-selection';
import { SelectionList, type SelectionListItem } from './SelectionList';
import './model-selector.css';

interface ModelSelectorModalProps {
  visible: boolean;
  onDismiss: () => void;
  onApply: (selection: ModelSelection) => void;
  /** Limits the models offered, for example to models with text output. */
  filterModel?: (model: FoundationModel) => boolean;
  /**
   * Shows "3. Inference" (the default). Without it a model that has no on-demand inference and no
   * profile can be chosen too, which a model that is trained does not need.
   */
  choosesInference?: boolean;
}

const SEARCH_TEXT = 'Find available models and inference';
const NO_INFERENCE_TEXT = 'This model has no inference option.';
const CATEGORY_OPTION: SelectProps.Option = {
  value: 'serverless',
  label: 'Serverless model providers',
};
const MODALITY_FILTERS = ['TEXT', 'IMAGE', 'VIDEO', 'AUDIO', 'EMBEDDING'];
const MODALITY_OPTIONS: MultiselectProps.Option[] = MODALITY_FILTERS.map((value) => ({
  value,
  label: formatModality(value),
}));

function selectedValues(options: readonly MultiselectProps.Option[]): string[] {
  return options.flatMap((option) => (option.value ? [option.value] : []));
}

function matchesModalities(modelModalities: string[], wanted: string[]): boolean {
  return wanted.length === 0 || wanted.some((modality) => modelModalities.includes(modality));
}

function modalityList(modalities: string[]): string {
  return modalities.map(formatModality).join(', ') || '-';
}

function providerItem(providerName: string): SelectionListItem {
  return {
    id: providerName,
    label: providerName,
    content: (
      <div className="bedrock-provider-option">
        <span className="bedrock-provider-mark" aria-hidden="true">
          {providerInitials(providerName)}
        </span>
        <span>{providerName}</span>
      </div>
    ),
  };
}

/** With the ID when another model of the list has the same name. */
function modelItem(model: FoundationModel, listed: readonly FoundationModel[]): SelectionListItem {
  const isNameShared = listed.some(
    (other) => other.modelId !== model.modelId && other.modelName === model.modelName,
  );
  return {
    id: model.modelId,
    label: isNameShared ? `${model.modelName} (${model.modelId})` : model.modelName,
    content: (
      <div className="bedrock-model-option">
        <div className="bedrock-model-option__name">{model.modelName}</div>
        <div className="bedrock-model-option__line">
          <strong>Input:</strong> {modalityList(model.inputModalities)}
        </div>
        <div className="bedrock-model-option__line">
          <strong>Output:</strong> {modalityList(model.outputModalities)}
        </div>
        {isNameShared && (
          <div className="bedrock-model-option__line">
            <strong>Model ID:</strong> {model.modelId}
          </div>
        )}
      </div>
    ),
  };
}

/** "On-demand" when the model supports it, then the system profiles that route to it. */
function inferenceOptions(
  model: FoundationModel,
  profiles: readonly SystemInferenceProfile[],
): SelectProps.Option[] {
  return [
    ...(supportsOnDemand(model)
      ? [{ value: ON_DEMAND_OPTION, label: 'On-demand', description: model.modelId }]
      : []),
    ...profiles.map((profile) => ({
      value: profile.id,
      label: profile.name,
      description: profile.id,
    })),
  ];
}

function InferenceDetails({
  model,
  profile,
}: {
  model: FoundationModel;
  profile: SystemInferenceProfile | null;
}) {
  return (
    <KeyValuePairs
      columns={1}
      items={
        profile
          ? [
              { label: 'Inference profile', value: profile.name },
              { label: 'Inference profile ID', value: profile.id },
            ]
          : [
              { label: 'Inference', value: 'On-demand' },
              { label: 'Model ID', value: model.modelId },
            ]
      }
    />
  );
}

/**
 * The console's "Select model" modal: a search and input and output modality filters, then
 * "1. Categories" (the serverless model providers), "2. Models" and "3. Inference" (on-demand
 * or a system inference profile). Mount it only while it is needed; it loads the catalog when it
 * opens. The console's provider logos are left out (they are the providers' trademarks); a tile
 * with the provider's initials stands in for them.
 */
export function ModelSelectorModal({
  visible,
  onDismiss,
  onApply,
  filterModel,
  choosesInference = true,
}: ModelSelectorModalProps) {
  const headingId = useId();
  const { data, error, isPending, refetch } = useModelOptions();
  const [searchText, setSearchText] = useState('');
  const [inputFilter, setInputFilter] = useState<readonly MultiselectProps.Option[]>([]);
  const [outputFilter, setOutputFilter] = useState<readonly MultiselectProps.Option[]>([]);
  const [chosenProvider, setChosenProvider] = useState<string | null>(null);
  const [modelId, setModelId] = useState<string | null>(null);
  const [inference, setInference] = useState<string | null>(null);

  const allProfiles = useMemo(
    () => (choosesInference ? (data?.inferenceProfiles ?? []) : []),
    [data, choosesInference],
  );
  const models = useMemo(() => {
    const wantedInput = selectedValues(inputFilter);
    const wantedOutput = selectedValues(outputFilter);
    return (data?.models ?? []).filter(
      (model) =>
        (filterModel?.(model) ?? true) &&
        matchesModalities(model.inputModalities, wantedInput) &&
        matchesModalities(model.outputModalities, wantedOutput) &&
        matchesModelSearch(model, allProfiles, searchText),
    );
  }, [data, filterModel, inputFilter, outputFilter, allProfiles, searchText]);

  const providers = useMemo(
    () => [...new Set(models.map((model) => model.providerName))].sort(),
    [models],
  );
  // The modal opens on Amazon, like the console, and falls back to the first provider left
  // when the filters hide the chosen one
  const provider =
    [chosenProvider, DEFAULT_PROVIDER].find(
      (candidate) => candidate !== null && providers.includes(candidate),
    ) ??
    providers[0] ??
    null;
  const providerModels = models.filter((model) => model.providerName === provider);
  const model = providerModels.find((candidate) => candidate.modelId === modelId);
  const profiles = model ? profilesForModel(model, allProfiles) : [];
  const options = model ? inferenceOptions(model, profiles) : [];
  const selectedInference = options.find((option) => option.value === inference) ?? null;
  const chosenProfile =
    inference === ON_DEMAND_OPTION
      ? null
      : (profiles.find((candidate) => candidate.id === inference) ?? null);

  function chooseProvider(nextProvider: string): void {
    setChosenProvider(nextProvider);
    setModelId(null);
    setInference(null);
  }

  function chooseModel(nextModelId: string): void {
    setModelId(nextModelId);
    const nextModel = providerModels.find((candidate) => candidate.modelId === nextModelId);
    if (!nextModel) return;
    const firstProfile = profilesForModel(nextModel, allProfiles)[0];
    setInference(supportsOnDemand(nextModel) ? ON_DEMAND_OPTION : (firstProfile?.id ?? null));
  }

  const isComplete = model !== undefined && (!choosesInference || selectedInference !== null);

  function apply(): void {
    if (!model || !isComplete) return;
    onApply(toModelSelection(model, chosenProfile));
  }

  const categoriesHeadingId = `${headingId}-categories`;
  const modelsHeadingId = `${headingId}-models`;
  const inferenceHeadingId = `${headingId}-inference`;

  return (
    <Modal
      visible={visible}
      onDismiss={onDismiss}
      size="large"
      header="Select model"
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" onClick={onDismiss}>
              Cancel
            </Button>
            <Button variant="primary" disabled={!isComplete} onClick={apply}>
              Apply
            </Button>
          </SpaceBetween>
        </Box>
      }
    >
      <SpaceBetween size="l">
        {error && (
          <ResourceErrorAlert error={error} resourceLabel="models" onRetry={() => void refetch()} />
        )}
        <div className="bedrock-model-selector__filters">
          <div className="bedrock-model-selector__search">
            <Input
              type="search"
              value={searchText}
              placeholder={SEARCH_TEXT}
              ariaLabel={SEARCH_TEXT}
              onChange={({ detail }) => setSearchText(detail.value)}
            />
          </div>
          <div className="bedrock-model-selector__filter">
            <Multiselect
              selectedOptions={inputFilter}
              onChange={({ detail }) => setInputFilter(detail.selectedOptions)}
              options={MODALITY_OPTIONS}
              placeholder="Choose options"
              inlineLabelText="Input"
              ariaLabel="Input"
            />
          </div>
          <div className="bedrock-model-selector__filter">
            <Multiselect
              selectedOptions={outputFilter}
              onChange={({ detail }) => setOutputFilter(detail.selectedOptions)}
              options={MODALITY_OPTIONS}
              placeholder="Choose options"
              inlineLabelText="Output"
              ariaLabel="Output"
            />
          </div>
        </div>
        {isPending ? (
          <StatusIndicator type="loading">Loading models</StatusIndicator>
        ) : (
          <div
            className={
              choosesInference
                ? 'bedrock-model-selector__columns'
                : 'bedrock-model-selector__columns bedrock-model-selector__columns--two'
            }
          >
            <div>
              <h3 id={categoriesHeadingId} className="bedrock-model-selector__heading">
                1. Categories
              </h3>
              <div className="bedrock-model-selector__column">
                <Select
                  selectedOption={CATEGORY_OPTION}
                  options={[CATEGORY_OPTION]}
                  ariaLabel="Category"
                  onChange={() => undefined}
                />
                <SelectionList
                  items={providers.map(providerItem)}
                  selectedId={provider}
                  onSelect={chooseProvider}
                  ariaLabelledby={categoriesHeadingId}
                  emptyText="No providers match the filters."
                />
              </div>
            </div>
            <div>
              <h3 id={modelsHeadingId} className="bedrock-model-selector__heading">
                2. Models
              </h3>
              <div className="bedrock-model-selector__column">
                <SelectionList
                  items={providerModels.map((candidate) => modelItem(candidate, providerModels))}
                  selectedId={model?.modelId ?? null}
                  onSelect={chooseModel}
                  ariaLabelledby={modelsHeadingId}
                  emptyText="No models match the filters."
                />
              </div>
            </div>
            {choosesInference && (
              <div>
                <h3 id={inferenceHeadingId} className="bedrock-model-selector__heading">
                  3. Inference
                </h3>
                <div className="bedrock-model-selector__column">
                  <Select
                    selectedOption={selectedInference}
                    options={options}
                    disabled={!model}
                    ariaLabelledby={inferenceHeadingId}
                    empty={NO_INFERENCE_TEXT}
                    onChange={({ detail }) => setInference(detail.selectedOption.value ?? null)}
                  />
                  <div className="bedrock-inference-details">
                    {model && selectedInference ? (
                      <InferenceDetails model={model} profile={chosenProfile} />
                    ) : (
                      <Box color="text-body-secondary" fontSize="body-s">
                        <i>
                          {model ? NO_INFERENCE_TEXT : 'Select a model to show inference options.'}
                        </i>
                      </Box>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </SpaceBetween>
    </Modal>
  );
}
