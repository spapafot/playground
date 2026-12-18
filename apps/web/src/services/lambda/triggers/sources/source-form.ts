import type { FunctionDetail } from '../../lambda-types';
import type { AddTriggerRequest } from '../triggers-api';

/** The Add button sits outside the form of the chosen source and submits it by this ID. */
export const TRIGGER_FORM_ID = 'lambda-trigger-form';

export interface SourceFormProps {
  functionDetail: FunctionDetail;
  /** Called with valid input only; the name shows in the messages. */
  onSubmit: (trigger: AddTriggerRequest, name: string) => void;
}
