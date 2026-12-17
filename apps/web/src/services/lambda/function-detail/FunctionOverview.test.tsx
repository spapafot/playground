import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { mockApi, renderApp } from '../../../test/test-utils';
import {
  createEventSourceMapping,
  createFunctionDetail,
  functionApiUrl,
  functionPageRoutes,
} from '../lambda-test-data';
import { toSamTemplate } from './sam-template';

const FUNCTION_NAME = 'orders-api';
const DETAIL_PATH = `/lambda/functions/${FUNCTION_NAME}`;
const detail = createFunctionDetail(FUNCTION_NAME, {
  environment: { STAGE: 'dev', DEBUG: 'true' },
  layers: [{ arn: 'arn:aws:lambda:us-east-1:000000000000:layer:shared:1', codeSize: 10 }],
});

afterEach(() => vi.restoreAllMocks());

describe('Function overview diagram', () => {
  it('should show triggers, layers and destinations by service', async () => {
    // Arrange
    mockApi({
      ...functionPageRoutes(detail),
      [functionApiUrl(FUNCTION_NAME, '/event-source-mappings')]: {
        body: {
          eventSourceMappings: [
            createEventSourceMapping('orders'),
            createEventSourceMapping('refunds', { uuid: 'second' }),
          ],
        },
      },
      [functionApiUrl(FUNCTION_NAME, '/destinations')]: {
        body: {
          destinations: [
            {
              condition: 'OnFailure',
              eventSourceMappingUuid: null,
              eventSourceArn: null,
              destinationArn: 'arn:aws:sns:us-east-1:000000000000:failed',
            },
          ],
        },
      },
    });

    // Act
    renderApp(DETAIL_PATH);

    // Assert
    const diagram = await screen.findByRole('group', { name: 'Function diagram' });
    expect(await within(diagram).findByText('(2)')).toBeInTheDocument();
    expect(await within(diagram).findByRole('link', { name: /SNS/ })).toHaveAttribute(
      'href',
      `${DETAIL_PATH}?tab=configure&subtab=destinations`,
    );
    expect(within(diagram).getByRole('link', { name: 'Layers' })).toBeInTheDocument();
    expect(within(diagram).getByRole('button', { name: 'Add destination' })).toBeInTheDocument();
  });

  it('should switch to the AWS SAM template', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi(functionPageRoutes(detail));
    renderApp(DETAIL_PATH);

    // Act
    await user.click(await screen.findByRole('button', { name: 'Template' }));

    // Assert
    expect(screen.getByLabelText('AWS SAM template')).toHaveTextContent('ordersapi:');
  });

  it('should download the package of the function', async () => {
    // Arrange
    const user = userEvent.setup();
    const urls: string[] = [];
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      urls.push(this.getAttribute('href') ?? '');
    });
    mockApi(functionPageRoutes(detail));
    renderApp(DETAIL_PATH);

    // Act
    await user.click(await screen.findByRole('button', { name: 'Download' }));
    await user.click(screen.getByRole('menuitem', { name: 'Download function code .zip' }));

    // Assert
    expect(urls).toEqual([functionApiUrl(FUNCTION_NAME, '/package')]);
  });
});

describe('toSamTemplate', () => {
  it('should quote text that YAML would read as another type', () => {
    const template = toSamTemplate(detail);

    expect(template).toContain('          STAGE: dev\n');
    expect(template).toContain('          DEBUG: "true"\n');
  });

  it('should write lists and leave out what is not set', () => {
    const template = toSamTemplate(detail);

    expect(template).toContain(
      '      Layers:\n        - arn:aws:lambda:us-east-1:000000000000:layer:shared:1\n',
    );
    expect(template).not.toContain('VpcConfig');
  });
});
