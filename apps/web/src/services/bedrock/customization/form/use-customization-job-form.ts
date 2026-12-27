import { useNavigate } from 'react-router-dom';

import { useNotifications } from '../../../../shell/notifications';
import { useJobForm } from '../../components/use-job-form';
import { customizationPaths } from '../customization-paths';
import { useCreateCustomizationJob } from '../customization-queries';
import type { CreateCustomizationJobInput } from '../customization-types';
import type { CommonJobValues } from './common-job-form';

interface CustomizationJobFormOptions<Values, Errors> {
  initialValues: () => Values;
  validate: (values: Values) => Errors;
  toInput: (values: Values, roleArn: string) => CreateCustomizationJobInput;
  /** Starts the success message, for example "Fine-tuning job". */
  jobLabel: string;
}

/** The state of a create form of custom models, which opens the page of the job that it made. */
export function useCustomizationJobForm<Values extends CommonJobValues, Errors>({
  jobLabel,
  ...options
}: CustomizationJobFormOptions<Values, Errors>) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  return useJobForm({
    ...options,
    createJob: useCreateCustomizationJob(),
    onCreated: (job) => {
      notify({ type: 'success', content: `${jobLabel} ${job.name} created.` });
      navigate(customizationPaths.job(job.arn));
    },
  });
}
