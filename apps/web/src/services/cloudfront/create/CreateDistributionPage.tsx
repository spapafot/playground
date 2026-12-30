import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { FormWizard } from '../../../components/FormWizard';
import { useWizardSteps, WIZARD_I18N_STRINGS } from '../../../components/use-wizard-steps';
import { useFormFlash } from '../../../shell/use-form-flash';
import { cloudFrontPaths } from '../cloudfront-paths';
import { useCreateDistribution } from '../cloudfront-queries';
import { validateWebAcl } from '../security/web-acl-form';
import { WebAclFields } from '../security/WebAclFields';
import {
  type CreateValues,
  initialValues,
  isStepValid,
  toCreateInput,
  validateGetStarted,
  validateOriginStep,
} from './create-form';
import { GetStartedStep } from './GetStartedStep';
import { ReviewStep } from './ReviewStep';
import { SpecifyOriginStep } from './SpecifyOriginStep';

const LAST_STEP = 3;

export function CreateDistributionPage() {
  const navigate = useNavigate();
  const flash = useFormFlash('cloudfront-create-distribution-page');
  const create = useCreateDistribution();
  const [values, setValues] = useState<CreateValues>(initialValues);
  const steps = useWizardSteps((stepIndex) => isStepValid(stepIndex, values), LAST_STEP);

  function submit(): void {
    create.mutate(toCreateInput(values), {
      onSuccess: ({ id }) => {
        flash.reportSuccess(`Distribution ${values.name.trim()} was created.`);
        navigate(cloudFrontPaths.distribution(id));
      },
      onError: (error) => flash.reportFailure(error, 'Failed to create distribution'),
    });
  }

  return (
    <FormWizard
      i18nStrings={WIZARD_I18N_STRINGS}
      activeStepIndex={steps.activeStepIndex}
      submitButtonText="Create distribution"
      isLoadingNextStep={create.isPending}
      onNavigate={({ detail }) => steps.navigate(detail.requestedStepIndex)}
      onCancel={() => navigate(cloudFrontPaths.distributions)}
      onSubmit={() => steps.submit(submit)}
      steps={[
        {
          title: 'Get started',
          description:
            'Connect your websites, apps, files, video streams, and other content to CloudFront. We optimize the performance, reliability, and security for your web traffic.',
          content: (
            <GetStartedStep
              values={values}
              errors={steps.showsErrors(0) ? validateGetStarted(values) : { tags: [] }}
              onChange={(changes) => setValues((current) => ({ ...current, ...changes }))}
            />
          ),
        },
        {
          title: 'Specify origin',
          content: (
            <SpecifyOriginStep
              values={values}
              errors={
                steps.showsErrors(1) ? validateOriginStep(values) : { origin: {}, behavior: {} }
              }
              onChange={setValues}
            />
          ),
        },
        {
          title: 'Enable security',
          content: (
            <WebAclFields
              values={values.webAcl}
              errors={steps.showsErrors(2) ? validateWebAcl(values.webAcl) : {}}
              onChange={(changes) =>
                setValues((current) => ({
                  ...current,
                  webAcl: { ...current.webAcl, ...changes },
                }))
              }
            />
          ),
        },
        {
          title: 'Review and create',
          content: <ReviewStep values={values} onEdit={steps.setActiveStepIndex} />,
        },
      ]}
    />
  );
}
