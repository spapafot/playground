import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import RadioGroup from '@cloudscape-design/components/radio-group';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useParams } from 'react-router-dom';

import { InfoLink } from '../../../components/InfoLink';
import { cloudFrontApi } from '../cloudfront-api';
import { cloudFrontPaths } from '../cloudfront-paths';
import type { DistributionDetail, ErrorResponse } from '../cloudfront-types';
import { FormPage } from '../distribution/FormPage';
import { LoadedDistribution, PartNotFound } from '../distribution/LoadedDistribution';
import { usePartForm } from '../distribution/use-part-form';
import {
  ERROR_CODES,
  type ErrorResponseErrors,
  type ErrorResponseValues,
  fromErrorResponseValues,
  reapplyErrorResponse,
  RESPONSE_CODES,
  STATUS_LABELS,
  toErrorResponseValues,
  validateErrorResponse,
} from './error-response-form';

const NO = 'no';
const YES = 'yes';

function statusOption(value: string) {
  return { value, label: STATUS_LABELS[value] ?? value };
}

interface ErrorResponseFormProps {
  distribution: DistributionDetail;
  /** Nothing for a new error response. */
  errorCode?: number;
}

function ErrorResponseForm({ distribution, errorCode }: ErrorResponseFormProps) {
  const { id: distributionId, errorResponses } = distribution;
  const { values, change, errors, isNew, pageProps } = usePartForm<
    ErrorResponse,
    ErrorResponseValues,
    ErrorResponseErrors
  >({
    distribution,
    findPart: (state) => state.errorResponses.find((response) => response.errorCode === errorCode),
    toValues: toErrorResponseValues,
    toSettings: fromErrorResponseValues,
    validate: validateErrorResponse,
    save: (response, loaded) =>
      loaded
        ? cloudFrontApi.updateErrorResponse(distributionId, { ...response, loaded })
        : cloudFrontApi.createErrorResponse(distributionId, response),
    label: 'custom error response',
    nameOf: (response) => String(response.errorCode),
    backPath: cloudFrontPaths.distribution(distributionId, 'errors'),
    reapply: reapplyErrorResponse,
    describe: (shown) => ({
      'Error caching minimum TTL': shown.minTtl,
      'Response page path': shown.isCustomized ? shown.pagePath : '',
      'HTTP Response code': shown.isCustomized ? shown.responseCode : '',
    }),
  });
  const takenCodes = errorResponses.map((response) => String(response.errorCode));

  return (
    <FormPage
      title={isNew ? 'Create custom error response' : 'Edit custom error response'}
      submitLabel={isNew ? 'Create custom error response' : 'Save changes'}
      {...pageProps}
    >
      <Container
        header={
          <Header variant="h2" info={<InfoLink topic="Error response" />}>
            Error response
          </Header>
        }
      >
        <SpaceBetween size="l">
          <FormField
            label="HTTP error code"
            description="Customize the custom error response when the origin sends this error code."
            errorText={errors.errorCode}
          >
            <Select
              selectedOption={values.errorCode ? statusOption(values.errorCode) : null}
              options={ERROR_CODES.map((code) => ({
                ...statusOption(code),
                disabled: takenCodes.includes(code),
                disabledReason: 'This error code has a custom error response.',
              }))}
              placeholder="Select error code"
              disabled={!isNew}
              onChange={({ detail }) => change({ errorCode: detail.selectedOption.value ?? '' })}
            />
          </FormField>
          <FormField
            label="Error caching minimum TTL"
            description="Enter the error caching minimum time to live (TTL), in seconds."
            errorText={errors.minTtl}
          >
            <Input
              value={values.minTtl}
              inputMode="numeric"
              onChange={({ detail }) => change({ minTtl: detail.value })}
            />
          </FormField>
          <FormField
            label="Customize error response"
            description="Send a custom error response instead of the error received from the origin."
          >
            <RadioGroup
              value={values.isCustomized ? YES : NO}
              items={[
                { value: NO, label: 'No' },
                { value: YES, label: 'Yes' },
              ]}
              onChange={({ detail }) => change({ isCustomized: detail.value === YES })}
            />
          </FormField>
          {values.isCustomized && (
            <SpaceBetween size="l">
              <FormField
                label="Response page path"
                description="Enter the path to the custom error response page."
                errorText={errors.pagePath}
              >
                <Input
                  value={values.pagePath}
                  placeholder="Enter response path"
                  onChange={({ detail }) => change({ pagePath: detail.value })}
                />
              </FormField>
              <FormField
                label="HTTP Response code"
                description="Choose the HTTP status code to return to the viewer. CloudFront can return a different status code to the viewer than what it received from the origin."
                errorText={errors.responseCode}
              >
                <Select
                  selectedOption={values.responseCode ? statusOption(values.responseCode) : null}
                  options={RESPONSE_CODES.map(statusOption)}
                  placeholder="Select response code"
                  onChange={({ detail }) =>
                    change({ responseCode: detail.selectedOption.value ?? '' })
                  }
                />
              </FormField>
            </SpaceBetween>
          )}
        </SpaceBetween>
      </Container>
    </FormPage>
  );
}

export function CreateErrorResponsePage() {
  return (
    <LoadedDistribution isForm>
      {(distribution) => <ErrorResponseForm distribution={distribution} />}
    </LoadedDistribution>
  );
}

export function EditErrorResponsePage() {
  const { errorCode = '' } = useParams();
  return (
    <LoadedDistribution isForm>
      {(distribution) =>
        distribution.errorResponses.some((response) => response.errorCode === Number(errorCode)) ? (
          <ErrorResponseForm distribution={distribution} errorCode={Number(errorCode)} />
        ) : (
          <PartNotFound
            part="Custom error response"
            name={errorCode}
            backHref={cloudFrontPaths.distribution(distribution.id, 'errors')}
          />
        )
      }
    </LoadedDistribution>
  );
}
