export interface Hyperparameter {
  /** The key that Bedrock takes. */
  name: string;
  label: string;
  description: string;
  /** Empty where the user has to choose. */
  defaultValue: string;
  min: number;
  max: number;
  isInteger: boolean;
}

const EPOCHS = {
  name: 'epochCount',
  label: 'Epochs',
  description: 'The maximum number of iterations through the entire training dataset.',
  isInteger: true,
};
const BATCH_SIZE = {
  name: 'batchSize',
  label: 'Batch size',
  description: 'The number of samples processed before updating model parameters.',
  isInteger: true,
};
const LEARNING_RATE = {
  name: 'learningRate',
  label: 'Learning rate',
  description:
    'Multiplier that influences the learning rate at which model parameters are updated after each batch.',
  isInteger: false,
};
const WARMUP_STEPS = {
  name: 'learningRateWarmupSteps',
  label: 'Learning rate warmup steps',
  description:
    'Number of iterations over which learning rate is gradually increased to the initial rate specified.',
  isInteger: true,
};

/** Nova from the console, the others from the AWS user guide. The emulator checks no value. */
const FAMILIES: { modelIds: RegExp; hyperparameters: Hyperparameter[] }[] = [
  {
    modelIds: /^amazon\.nova-(micro|lite|pro)-/,
    hyperparameters: [
      { ...EPOCHS, min: 1, max: 50, defaultValue: '2' },
      { ...BATCH_SIZE, min: 1, max: 1, defaultValue: '1' },
      { ...LEARNING_RATE, min: 0.000001, max: 0.0001, defaultValue: '0.00001' },
      { ...WARMUP_STEPS, min: 0, max: 20, defaultValue: '10' },
    ],
  },
  {
    modelIds: /^amazon\.titan-embed-image-/,
    hyperparameters: [
      { ...EPOCHS, min: 1, max: 100, defaultValue: '' },
      { ...BATCH_SIZE, min: 256, max: 9216, defaultValue: '576' },
      { ...LEARNING_RATE, min: 0.00000005, max: 1, defaultValue: '0.00005' },
    ],
  },
  {
    modelIds: /^meta\.llama3-1-8b-/,
    hyperparameters: [
      { ...EPOCHS, min: 1, max: 10, defaultValue: '5' },
      { ...BATCH_SIZE, min: 1, max: 1, defaultValue: '1' },
      { ...LEARNING_RATE, min: 0.000005, max: 0.1, defaultValue: '0.0001' },
    ],
  },
];

const INTEGER_PATTERN = /^\d+$/;
const DECIMAL_PATTERN = /^(\d+(\.\d*)?|\.\d+)([eE][-+]?\d+)?$/;
const MAX_DECIMALS = 10;

/** Empty for a model that Playground doesn't know: its job uses the model's defaults. */
export function hyperparametersOf(modelId: string): readonly Hyperparameter[] {
  return FAMILIES.find(({ modelIds }) => modelIds.test(modelId))?.hyperparameters ?? [];
}

/** The console shows such a value and doesn't let it be changed. */
export function isFixed({ min, max }: Hyperparameter): boolean {
  return min === max;
}

export function defaultHyperparameters(modelId: string): Record<string, string> {
  return Object.fromEntries(
    hyperparametersOf(modelId).map(({ name, defaultValue }) => [name, defaultValue]),
  );
}

/** "0.00000005", where String() would write "5e-8". */
function formatNumber(value: number): string {
  return Number.isInteger(value) ? String(value) : value.toFixed(MAX_DECIMALS).replace(/0+$/, '');
}

export function hyperparameterConstraint({ min, max, isInteger }: Hyperparameter): string {
  const range = `between ${formatNumber(min)} and ${formatNumber(max)}`;
  return isInteger ? `Enter an integer ${range}.` : `Enter a float value ${range}`;
}

export function validateHyperparameter(
  hyperparameter: Hyperparameter,
  value: string,
): string | undefined {
  const text = value.trim();
  const pattern = hyperparameter.isInteger ? INTEGER_PATTERN : DECIMAL_PATTERN;
  const isValid =
    pattern.test(text) && Number(text) >= hyperparameter.min && Number(text) <= hyperparameter.max;
  return isValid ? undefined : hyperparameterConstraint(hyperparameter);
}
