import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import RadioGroup from '@cloudscape-design/components/radio-group';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table from '@cloudscape-design/components/table';
import { useState } from 'react';

import { useLoadedState } from '../../../api/use-loaded-state';
import { ChangedElsewhereAlert } from '../../../components/ChangedElsewhereAlert';
import { EmptyState } from '../../../components/EmptyState';
import { RouterLink } from '../../../components/RouterLink';
import { changedFields } from '../../../utils/changed-fields';
import { EditFunctionForm } from '../components/EditFunctionForm';
import { FunctionFormPage } from '../components/FunctionFormPage';
import { formatArchitecture, runtimeLabel } from '../lambda-format';
import { lambdaPaths } from '../lambda-paths';
import { lambdaQueryKeys, useUpdateConfiguration } from '../lambda-queries';
import type { FunctionDetail, UpdateConfigurationInput } from '../lambda-types';
import { useLayers, useLayerVersions } from './layers-api';

const LAYER_VERSION_ARN_PATTERN = /^arn:[^:]+:lambda:[^:]+:[^:]+:layer:[A-Za-z0-9_-]+:\d+$/;
const MAX_LAYERS = 5;

type LayerSource = 'custom' | 'arn';

function AddLayerForm({ functionDetail }: { functionDetail: FunctionDetail }) {
  const { functionName } = functionDetail;
  const currentArns = functionDetail.layers.map(({ arn }) => arn);
  const mutation = useUpdateConfiguration(functionName);
  const layers = useLayers();
  const [source, setSource] = useState<LayerSource>('custom');
  const [layerName, setLayerName] = useState('');
  const [arn, setArn] = useState('');
  const [isSubmitted, setIsSubmitted] = useState(false);
  const versions = useLayerVersions(source === 'custom' ? layerName : '');
  const layerOptions = (layers.data ?? []).map((layer) => ({
    value: layer.layerName,
    description: layer.description || undefined,
  }));
  const versionOptions = (versions.data ?? []).map((version) => ({
    value: version.layerVersionArn,
    label: String(version.version),
    description: version.description || undefined,
  }));
  const error = !LAYER_VERSION_ARN_PATTERN.test(arn)
    ? source === 'arn'
      ? 'Enter the ARN of a layer version. It ends in the version number.'
      : 'Choose a layer and a version.'
    : currentArns.includes(arn)
      ? 'The function already has this layer version.'
      : undefined;

  function getInput(): UpdateConfigurationInput | undefined {
    setIsSubmitted(true);
    return error ? undefined : { addedLayer: arn };
  }

  return (
    <EditFunctionForm
      functionName={functionName}
      title="Add layer"
      submitLabel="Add"
      backPath={lambdaPaths.function(functionName, 'code')}
      mutation={mutation}
      getInput={getInput}
    >
      <Container header={<Header variant="h2">Function runtime settings</Header>}>
        <KeyValuePairs
          columns={2}
          items={[
            { label: 'Runtime', value: runtimeLabel(functionDetail.runtime) },
            { label: 'Architecture', value: formatArchitecture(functionDetail.architectures) },
          ]}
        />
      </Container>
      <Container header={<Header variant="h2">Choose a layer</Header>}>
        <SpaceBetween size="l">
          <FormField label="Layer source">
            <RadioGroup
              ariaLabel="Layer source"
              value={source}
              onChange={({ detail }) => {
                setSource(detail.value as LayerSource);
                setLayerName('');
                setArn('');
              }}
              items={[
                {
                  value: 'custom',
                  label: 'Custom layers',
                  description: 'Choose a layer that you created in this account.',
                },
                {
                  value: 'arn',
                  label: 'Specify an ARN',
                  description: 'Specify a layer by providing the ARN.',
                },
              ]}
            />
          </FormField>
          {source === 'custom' ? (
            <SpaceBetween size="l">
              <FormField
                label="Custom layers"
                constraintText={
                  <RouterLink href={lambdaPaths.createLayer}>Create a new layer</RouterLink>
                }
                errorText={isSubmitted && !layerName ? error : undefined}
              >
                <Select
                  selectedOption={layerName ? { value: layerName } : null}
                  options={layerOptions}
                  placeholder="Choose"
                  empty="No layers"
                  statusType={layers.isPending ? 'loading' : layers.isError ? 'error' : 'finished'}
                  loadingText="Loading layers"
                  errorText="Layers couldn't be loaded"
                  ariaLabel="Custom layers"
                  onChange={({ detail }) => {
                    setLayerName(detail.selectedOption.value ?? '');
                    setArn('');
                  }}
                />
              </FormField>
              <FormField label="Version" errorText={isSubmitted && layerName ? error : undefined}>
                <Select
                  selectedOption={versionOptions.find((option) => option.value === arn) ?? null}
                  options={versionOptions}
                  placeholder="Choose"
                  disabled={!layerName}
                  statusType={versions.isFetching ? 'loading' : 'finished'}
                  loadingText="Loading versions"
                  ariaLabel="Version"
                  onChange={({ detail }) => setArn(detail.selectedOption.value ?? '')}
                />
              </FormField>
            </SpaceBetween>
          ) : (
            <FormField
              label="Layer version ARN"
              errorText={isSubmitted ? error : undefined}
              stretch
            >
              <Input
                value={arn}
                ariaLabel="Layer version ARN"
                onChange={({ detail }) => setArn(detail.value.trim())}
              />
            </FormField>
          )}
        </SpaceBetween>
      </Container>
    </EditFunctionForm>
  );
}

export function AddLayerPage() {
  return (
    <FunctionFormPage>
      {(functionDetail) => <AddLayerForm functionDetail={functionDetail} />}
    </FunctionFormPage>
  );
}

function moveItem(items: string[], index: number, offset: number): string[] {
  const moved = [...items];
  const [item] = moved.splice(index, 1);
  if (item !== undefined) moved.splice(index + offset, 0, item);
  return moved;
}

function EditLayersForm({ functionDetail }: { functionDetail: FunctionDetail }) {
  const { functionName } = functionDetail;
  const mutation = useUpdateConfiguration(functionName);
  const { state, hasChanged, reloadAfter } = useLoadedState(
    lambdaQueryKeys.function(functionName),
    functionDetail,
  );
  const loadedArns = state.layers.map(({ arn }) => arn);
  const [arns, setArns] = useState(loadedArns);

  function getInput(): UpdateConfigurationInput {
    const { layers } = changedFields({ layers: loadedArns }, { layers: arns });
    return layers ? { layers, loaded: { layers: state.layers } } : {};
  }

  return (
    <EditFunctionForm
      functionName={functionName}
      title="Edit layers"
      backPath={lambdaPaths.function(functionName, 'code')}
      mutation={mutation}
      getInput={getInput}
      reloadAfter={reloadAfter}
      notice={
        hasChanged && (
          <ChangedElsewhereAlert setting="The layers of the function">
            It now has {state.layers.length === 0 ? 'no layers' : loadedArns.join(', ')}. Saving
            again replaces them with the list above.
          </ChangedElsewhereAlert>
        )
      }
    >
      <Table
        items={arns}
        wrapLines
        ariaLabels={{ tableLabel: 'Layers' }}
        header={
          <Header
            variant="h2"
            counter={`(${arns.length}/${MAX_LAYERS})`}
            description="Lambda applies layers in this order. A later layer overwrites files of the same name."
          >
            Layers
          </Header>
        }
        empty={<EmptyState title="No layers" description="Save to remove every layer." />}
        columnDefinitions={[
          { id: 'order', header: 'Merge order', cell: (arn) => arns.indexOf(arn) + 1 },
          { id: 'arn', header: 'Version ARN', cell: (arn) => arn, isRowHeader: true },
          {
            id: 'actions',
            header: 'Actions',
            cell: (arn) => {
              const index = arns.indexOf(arn);
              return (
                <SpaceBetween direction="horizontal" size="xs">
                  <Button
                    iconName="angle-up"
                    variant="icon"
                    formAction="none"
                    ariaLabel={`Move ${arn} earlier`}
                    disabled={index === 0}
                    onClick={() => setArns((current) => moveItem(current, index, -1))}
                  />
                  <Button
                    iconName="angle-down"
                    variant="icon"
                    formAction="none"
                    ariaLabel={`Move ${arn} later`}
                    disabled={index === arns.length - 1}
                    onClick={() => setArns((current) => moveItem(current, index, 1))}
                  />
                  <Button
                    formAction="none"
                    ariaLabel={`Remove ${arn}`}
                    onClick={() => setArns((current) => current.filter((item) => item !== arn))}
                  >
                    Remove
                  </Button>
                </SpaceBetween>
              );
            },
          },
        ]}
      />
    </EditFunctionForm>
  );
}

export function EditLayersPage() {
  return (
    <FunctionFormPage>
      {(functionDetail) => <EditLayersForm functionDetail={functionDetail} />}
    </FunctionFormPage>
  );
}
