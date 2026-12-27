import { useNavigate } from 'react-router-dom';

import { useNotifications } from '../../../../../shell/notifications';
import { useJobForm } from '../../../components/use-job-form';
import { buildAssessPaths } from '../../build-assess-paths';
import { useCreateEvaluationJob } from '../../build-assess-queries';
import type { CreateEvaluationJobInput } from '../../build-assess-types';
import type { CommonEvaluationValues } from './common-form';

interface EvaluationFormOptions<Values, Errors> {
  initialValues: (now: Date) => Values;
  validate: (values: Values) => Errors;
  toInput: (values: Values, roleArn: string) => CreateEvaluationJobInput;
}

/** The state of a create form of evaluations, which opens the page of the job that it made. */
export function useEvaluationForm<Values extends CommonEvaluationValues, Errors>({
  initialValues,
  validate,
  toInput,
}: EvaluationFormOptions<Values, Errors>) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  return useJobForm({
    initialValues: () => initialValues(new Date()),
    validate,
    toInput,
    createJob: useCreateEvaluationJob(),
    onCreated: (job) => {
      notify({ type: 'success', content: `Evaluation job ${job.name} created.` });
      navigate(buildAssessPaths.evaluation(job.arn));
    },
  });
}
