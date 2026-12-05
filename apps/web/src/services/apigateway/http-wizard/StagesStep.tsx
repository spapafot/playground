import AttributeEditor from '@cloudscape-design/components/attribute-editor';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import Toggle from '@cloudscape-design/components/toggle';

import { InfoLink } from '../../../components/InfoLink';
import {
  createEmptyStage,
  type HttpApiWizardValues,
  type StageDraft,
  type StageErrors,
} from './http-wizard-model';

interface StagesStepProps {
  values: HttpApiWizardValues;
  errors: StageErrors[];
  onChange: (stages: StageDraft[]) => void;
}

export function StagesStep({ values, errors, onChange }: StagesStepProps) {
  function changeStage(index: number, changes: Partial<StageDraft>): void {
    onChange(
      values.stages.map((stage, stageIndex) =>
        stageIndex === index ? { ...stage, ...changes } : stage,
      ),
    );
  }

  return (
    <Container
      header={
        <Header
          variant="h2"
          info={<InfoLink topic="Configure stages" />}
          description="Stages are independently configurable environments that your API can be deployed to. You must deploy to a stage for API configuration changes to take effect, unless that stage is configured to autodeploy. By default, all HTTP APIs created through the console have a default stage named $default. All changes that you make to your API are autodeployed to that stage. You can add stages that represent environments such as development or production."
        >
          Configure stages
        </Header>
      }
    >
      <AttributeEditor
        items={values.stages}
        addButtonText="Add stage"
        removeButtonText="Remove"
        removeButtonAriaLabel={(stage) => `Remove stage ${stage.name}`}
        empty="No stages"
        onAddButtonClick={() => onChange([...values.stages, createEmptyStage()])}
        onRemoveButtonClick={({ detail }) =>
          onChange(values.stages.filter((_stage, index) => index !== detail.itemIndex))
        }
        gridLayout={[{ rows: [[7, 5]], removeButton: { width: 'auto' } }]}
        definition={[
          {
            label: 'Stage name',
            errorText: (_stage, index) => errors[index]?.name,
            control: (stage, index) => (
              <Input
                value={stage.name}
                ariaLabel={`${stage.name} ${index} Name`}
                onChange={({ detail }) => changeStage(index, { name: detail.value })}
              />
            ),
          },
          {
            label: 'Auto-deploy',
            control: (stage, index) => (
              <Toggle
                checked={stage.autoDeploy}
                ariaLabel={`${stage.name} ${index} Auto-deploy`}
                onChange={({ detail }) => changeStage(index, { autoDeploy: detail.checked })}
              />
            ),
          },
        ]}
      />
    </Container>
  );
}
