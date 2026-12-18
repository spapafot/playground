import { screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, type MockInstance, vi } from 'vitest';

import { mockApi, renderApp } from '../../test/test-utils';
import { createFunctionDetail, functionPageRoutes } from './lambda-test-data';

const FUNCTION_NAME = 'orders-api';
const BASE_PATH = `/lambda/functions/${FUNCTION_NAME}`;

describe('Lambda forms', () => {
  let consoleError: MockInstance<typeof console.error>;
  let consoleWarn: MockInstance<typeof console.warn>;

  beforeEach(() => {
    consoleError = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    consoleWarn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  function consoleMessages(): string {
    return [...consoleError.mock.calls, ...consoleWarn.mock.calls].flat().map(String).join('\n');
  }

  it.each([
    ['Edit VPC', `${BASE_PATH}/edit/vpc`, /^VPC/],
    ['Add permissions', `${BASE_PATH}/add/permissions`, /^Action/],
    ['Create code signing configuration', '/lambda/code-signing-configurations/create', /^Add/],
  ])('should render %s without a React or Cloudscape warning', async (_form, path, control) => {
    // Arrange
    mockApi(functionPageRoutes(createFunctionDetail(FUNCTION_NAME)));

    // Act
    renderApp(path);
    await screen.findAllByRole('button', { name: control });

    // Assert
    expect(consoleMessages()).not.toMatch(/unique "key"|\[AwsUi\]/);
  });
});
