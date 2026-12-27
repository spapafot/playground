import Box from '@cloudscape-design/components/box';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { InfoLink } from '../../../../components/InfoLink';
import { hyperparameterConstraint, hyperparametersOf, isFixed } from './hyperparameters';

interface HyperparametersFieldsProps {
  /** Null until a source model is chosen. */
  modelId: string | null;
  values: Readonly<Record<string, string>>;
  errors: Readonly<Record<string, string | undefined>> | null;
  onChange: (values: Record<string, string>) => void;
}

export function HyperparametersFields({
  modelId,
  values,
  errors,
  onChange,
}: HyperparametersFieldsProps) {
  const hyperparameters = modelId ? hyperparametersOf(modelId) : [];
  return (
    <Container
      header={
        <Header variant="h2" info={<InfoLink topic="Hyperparameters" />}>
          Hyperparameters
        </Header>
      }
    >
      {hyperparameters.length === 0 ? (
        <Box color="text-body-secondary">
          {modelId
            ? "Playground doesn't know the hyperparameters of this model. The job uses the model's defaults."
            : 'Select a source model to display hyperparameters'}
        </Box>
      ) : (
        <SpaceBetween size="l">
          {hyperparameters.map((hyperparameter) => {
            const { name, label, description, isInteger } = hyperparameter;
            return (
              <FormField
                key={name}
                label={label}
                description={description}
                constraintText={
                  isFixed(hyperparameter) ? undefined : hyperparameterConstraint(hyperparameter)
                }
                errorText={errors?.[name]}
              >
                <Input
                  value={values[name] ?? ''}
                  inputMode={isInteger ? 'numeric' : 'decimal'}
                  disabled={isFixed(hyperparameter)}
                  onChange={({ detail }) => onChange({ ...values, [name]: detail.value })}
                />
              </FormField>
            );
          })}
        </SpaceBetween>
      )}
    </Container>
  );
}
