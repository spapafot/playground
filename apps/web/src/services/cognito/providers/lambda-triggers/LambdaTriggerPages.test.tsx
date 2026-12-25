import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { changedElsewhere } from '../../../../test/changed-elsewhere';
import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../../test/test-utils';
import { cognitoApiUrls, createUserPoolDetail, TEST_POOL_ID } from '../../cognito-test-data';
import type { LambdaTrigger, UserPoolDetail } from '../../cognito-types';
import {
  createLambdaFunctions,
  OTHER_FUNCTION_ARN,
  providersApiUrls,
  providersPages,
  TEST_FUNCTION_ARN,
} from '../providers-test-data';

type Routes = Parameters<typeof mockApi>[0];

const PRE_SIGN_UP: LambdaTrigger = {
  trigger: 'PreSignUp',
  lambdaArn: TEST_FUNCTION_ARN,
  lambdaVersion: null,
};
const TOKEN_TRIGGER: LambdaTrigger = {
  trigger: 'PreTokenGenerationConfig',
  lambdaArn: OTHER_FUNCTION_ARN,
  lambdaVersion: 'V2_0',
};

function mockPool(pool: Partial<UserPoolDetail> = {}, routes: Routes = {}) {
  return mockApi({
    [cognitoApiUrls.userPool()]: { body: { userPool: createUserPoolDetail(pool) } },
    [providersApiUrls.lambdaFunctions]: { body: { functions: createLambdaFunctions() } },
    ...routes,
  });
}

async function chooseFunction(
  user: ReturnType<typeof userEvent.setup>,
  functionName: string,
): Promise<void> {
  await user.click(await screen.findByRole('button', { name: /Lambda function/ }));
  await user.click(await screen.findByRole('option', { name: new RegExp(functionName) }));
}

describe('ExtensionsPage', () => {
  it('should list the triggers with their function and event version', async () => {
    // Arrange
    mockPool({ lambdaTriggers: [TOKEN_TRIGGER, PRE_SIGN_UP] });

    // Act
    renderApp(providersPages.extensions);

    // Assert
    expect(await screen.findByText('Pre sign-up')).toBeInTheDocument();
    expect(screen.getByText('Pre token generation')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'lc-cog-prov-fn' })).toHaveAttribute(
      'href',
      '/lambda/functions/lc-cog-prov-fn',
    );
    expect(screen.getByText('Basic features + access token customization')).toBeInTheDocument();
    expect(screen.getByText('(2)')).toBeInTheDocument();
  });

  it('should show the empty state with the add button', async () => {
    // Arrange
    mockPool();

    // Act
    renderApp(providersPages.extensions);

    // Assert
    expect(await screen.findByText('No Lambda triggers')).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'Add Lambda trigger' })).toHaveLength(2);
  });

  it('should enable Edit and Delete once a trigger is selected', async () => {
    // Arrange
    const user = userEvent.setup();
    mockPool({ lambdaTriggers: [PRE_SIGN_UP] });
    renderApp(providersPages.extensions);
    const editButton = await screen.findByRole('button', { name: 'Edit' });
    expect(editButton).toBeDisabled();

    // Act
    await user.click(await screen.findByRole('radio', { name: 'Select Pre sign-up' }));

    // Assert
    expect(editButton).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Delete' })).toBeEnabled();
  });

  it('should delete the selected trigger after confirmation', async () => {
    // Arrange
    const user = userEvent.setup();
    let isDeleted = false;
    const fetchMock = mockPool(undefined, {
      [cognitoApiUrls.userPool()]: () => ({
        body: {
          userPool: createUserPoolDetail({ lambdaTriggers: isDeleted ? [] : [TOKEN_TRIGGER] }),
        },
      }),
      [`DELETE ${providersApiUrls.lambdaTrigger('PreTokenGeneration')}`]: () => {
        isDeleted = true;
        return { status: 204 };
      },
    });
    renderApp(providersPages.extensions);
    await user.click(await screen.findByRole('radio', { name: 'Select Pre token generation' }));
    await user.click(screen.getByRole('button', { name: 'Delete' }));
    const dialog = await screen.findByRole('dialog', { name: 'Delete Lambda trigger?' });
    expect(dialog).toHaveTextContent(`the statement playground-cognito-${TEST_POOL_ID} of the`);

    // Act
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

    // Assert
    expect(await screen.findByText('Pre token generation Lambda trigger deleted.')).toBeVisible();
    expect(
      getRequestBodies(fetchMock, 'DELETE', providersApiUrls.lambdaTrigger('PreTokenGeneration')),
    ).toHaveLength(1);
  });

  it('should say the pool does not exist when it answers 404', async () => {
    // Arrange
    mockPool(
      {},
      {
        [cognitoApiUrls.userPool()]: {
          status: 404,
          body: errorBody('ResourceNotFoundException', 'User pool does not exist.'),
        },
      },
    );

    // Act
    renderApp(providersPages.extensions);

    // Assert
    expect(await screen.findByText('User pool not found')).toBeInTheDocument();
  });
});

describe('custom senders', () => {
  const KMS_KEY_ARN = 'arn:aws:kms:us-east-1:000000000000:key/lc-cog-key';
  const EMAIL_SENDER: LambdaTrigger = {
    trigger: 'CustomEmailSender',
    lambdaArn: TEST_FUNCTION_ARN,
    lambdaVersion: 'V1_0',
  };
  const kmsRoutes: Routes = { '/api/kms/keys?manager=customer': { body: { keys: [] } } };

  it('should add a sender with the KMS key of the other one', async () => {
    // Arrange
    const user = userEvent.setup();
    const url = providersApiUrls.lambdaTrigger('CustomSMSSender');
    const fetchMock = mockPool(
      { lambdaTriggers: [EMAIL_SENDER], lambdaKmsKeyId: KMS_KEY_ARN },
      { ...kmsRoutes, [`PUT ${url}`]: { status: 204 } },
    );
    renderApp(providersPages.addTrigger);
    await user.click(await screen.findByRole('radio', { name: /^Messaging/ }));
    await user.click(screen.getByRole('radio', { name: /Custom SMS sender trigger/ }));
    await chooseFunction(user, 'lc-cog-prov-fn');

    // Act
    await user.click(screen.getByRole('button', { name: 'Add Lambda trigger' }));

    // Assert
    expect(await screen.findByText('Custom SMS sender Lambda trigger added.')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PUT', url)).toEqual([
      {
        lambdaArn: TEST_FUNCTION_ARN,
        kmsKeyArn: KMS_KEY_ARN,
        loaded: [],
        loadedKmsKeyArn: KMS_KEY_ARN,
      },
    ]);
  });

  it.each([
    ['no key', '', 'Choose a KMS key.'],
    ['a key ID', '11111111-2222-3333-4444-555555555555', 'Choose a key or enter its ARN.'],
  ])('should refuse %s', async (_case, key, message) => {
    // Arrange
    const user = userEvent.setup();
    const url = providersApiUrls.lambdaTrigger('CustomEmailSender');
    const fetchMock = mockPool({ lambdaTriggers: [EMAIL_SENDER] }, kmsRoutes);
    renderApp(providersPages.editTrigger('CustomEmailSender'));
    const field = await screen.findByRole('combobox', { name: 'AWS KMS key' });
    await user.clear(field);
    if (key) await user.type(field, key);
    await chooseFunction(user, 'lc-cog-prov-other');

    // Act
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(await screen.findByText(message)).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PUT', url)).toEqual([]);
  });

  it('should save over a key that was changed elsewhere only on a second try', async () => {
    // Arrange
    const user = userEvent.setup();
    const url = providersApiUrls.lambdaTrigger('CustomEmailSender');
    const poolWith = (lambdaKmsKeyId: string) => ({
      userPool: createUserPoolDetail({ lambdaTriggers: [EMAIL_SENDER], lambdaKmsKeyId }),
    });
    const fetchMock = mockPool(
      {},
      {
        ...kmsRoutes,
        ...changedElsewhere({
          read: cognitoApiUrls.userPool(),
          save: `PUT ${url}`,
          before: poolWith(KMS_KEY_ARN),
          after: poolWith(`${KMS_KEY_ARN}-2`),
        }),
      },
    );
    renderApp(providersPages.editTrigger('CustomEmailSender'));
    await chooseFunction(user, 'lc-cog-prov-other');

    // Act
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(await screen.findByText(/and the KMS key of the custom senders/)).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(await screen.findByText('Custom email sender Lambda trigger updated.')).toBeVisible();
    const attachment = {
      lambdaArn: OTHER_FUNCTION_ARN,
      kmsKeyArn: KMS_KEY_ARN,
      loaded: [EMAIL_SENDER],
    };
    expect(getRequestBodies(fetchMock, 'PUT', url)).toEqual([
      { ...attachment, loadedKmsKeyArn: KMS_KEY_ARN },
      { ...attachment, loadedKmsKeyArn: `${KMS_KEY_ARN}-2` },
    ]);
  });
});

describe('EditLambdaTriggerPage', () => {
  it('should say that a replaced function keeps its permission', async () => {
    // Arrange
    const user = userEvent.setup();
    mockPool({ lambdaTriggers: [PRE_SIGN_UP] });
    renderApp(providersPages.editTrigger('PreSignUp'));
    await screen.findByRole('button', { name: 'Save changes' });
    expect(screen.queryByText(/keeps the permission/)).not.toBeInTheDocument();

    // Act
    await chooseFunction(user, 'lc-cog-prov-other');

    // Assert
    expect(screen.getByText(/keeps the permission/)).toHaveTextContent(/^lc-cog-prov-fn keeps/);
  });
});

describe('AddLambdaTriggerPage', () => {
  it('should add a trigger of another category with the chosen function', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockPool(
      {},
      { [`PUT ${providersApiUrls.lambdaTrigger('CustomMessage')}`]: { status: 204 } },
    );
    renderApp(providersPages.addTrigger);
    await user.click(await screen.findByRole('radio', { name: /^Messaging/ }));
    await chooseFunction(user, 'lc-cog-prov-fn');

    // Act
    await user.click(screen.getByRole('button', { name: 'Add Lambda trigger' }));

    // Assert
    expect(await screen.findByText('Custom message Lambda trigger added.')).toBeVisible();
    expect(
      getRequestBodies(fetchMock, 'PUT', providersApiUrls.lambdaTrigger('CustomMessage')),
    ).toEqual([{ lambdaArn: TEST_FUNCTION_ARN, loaded: [] }]);
  });

  it('should send the event version of a pre token generation trigger', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockPool(
      {},
      { [`PUT ${providersApiUrls.lambdaTrigger('PreTokenGeneration')}`]: { status: 204 } },
    );
    renderApp(providersPages.addTrigger);
    await user.click(await screen.findByRole('radio', { name: /^Authentication/ }));
    await user.click(screen.getByRole('radio', { name: /Pre token generation trigger/ }));
    await chooseFunction(user, 'lc-cog-prov-other');
    await user.click(
      screen.getByRole('radio', {
        name: /Basic features \+ access token customization for user and machine identities/,
      }),
    );

    // Act
    await user.click(screen.getByRole('button', { name: 'Add Lambda trigger' }));

    // Assert
    await screen.findByText('Pre token generation Lambda trigger added.');
    expect(
      getRequestBodies(fetchMock, 'PUT', providersApiUrls.lambdaTrigger('PreTokenGeneration')),
    ).toEqual([{ lambdaArn: OTHER_FUNCTION_ARN, lambdaVersion: 'V3_0', loaded: [] }]);
  });

  it('should offer only basic features for pre token generation on Lite', async () => {
    // Arrange
    const user = userEvent.setup();
    mockPool({ tier: 'LITE' });
    renderApp(providersPages.addTrigger);
    await user.click(await screen.findByRole('radio', { name: /^Authentication/ }));

    // Act
    await user.click(screen.getByRole('radio', { name: /Pre token generation trigger/ }));

    // Assert
    expect(screen.getByRole('radio', { name: /^Basic features$/ })).toBeEnabled();
    expect(
      screen.getByRole('radio', { name: /^Basic features \+ access token customization$/ }),
    ).toBeDisabled();
  });

  it('should not offer the triggers the pool already has', async () => {
    // Arrange
    mockPool({ lambdaTriggers: [PRE_SIGN_UP] });

    // Act
    renderApp(providersPages.addTrigger);

    // Assert
    expect(
      await screen.findByRole('radio', { name: /Post confirmation trigger/ }),
    ).toBeInTheDocument();
    expect(screen.queryByRole('radio', { name: /Pre sign-up trigger/ })).not.toBeInTheDocument();
  });

  it('should ask for a function before calling the API', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockPool();
    renderApp(providersPages.addTrigger);
    await screen.findByRole('radio', { name: /Pre sign-up trigger/ });

    // Act
    await user.click(screen.getByRole('button', { name: 'Add Lambda trigger' }));

    // Assert
    expect(screen.getByText('Choose a Lambda function.')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PUT', providersApiUrls.lambdaTrigger('PreSignUp'))).toEqual(
      [],
    );
  });

  it('should report a refusal from the emulator', async () => {
    // Arrange
    const user = userEvent.setup();
    mockPool(
      {},
      {
        [`PUT ${providersApiUrls.lambdaTrigger('PreSignUp')}`]: {
          status: 400,
          body: errorBody('InvalidParameterException', 'The function is not valid.'),
        },
      },
    );
    renderApp(providersPages.addTrigger);
    await chooseFunction(user, 'lc-cog-prov-fn');

    // Act
    await user.click(screen.getByRole('button', { name: 'Add Lambda trigger' }));

    // Assert
    expect(
      await screen.findByText('Failed to add the Pre sign-up Lambda trigger'),
    ).toBeInTheDocument();
    expect(screen.getByText('The function is not valid.')).toBeInTheDocument();
  });
});

describe('EditLambdaTriggerPage', () => {
  it('should save the trigger with another function and event version', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockPool(
      { lambdaTriggers: [TOKEN_TRIGGER] },
      { [`PUT ${providersApiUrls.lambdaTrigger('PreTokenGeneration')}`]: { status: 204 } },
    );
    renderApp(providersPages.editTrigger('PreTokenGeneration'));
    expect(
      await screen.findByRole('radio', { name: /^Basic features \+ access token customization$/ }),
    ).toBeChecked();
    await chooseFunction(user, 'lc-cog-prov-fn');
    await user.click(screen.getByRole('radio', { name: /^Basic features$/ }));

    // Act
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(await screen.findByText('Pre token generation Lambda trigger updated.')).toBeVisible();
    expect(
      getRequestBodies(fetchMock, 'PUT', providersApiUrls.lambdaTrigger('PreTokenGeneration')),
    ).toEqual([{ lambdaArn: TEST_FUNCTION_ARN, lambdaVersion: 'V1_0', loaded: [TOKEN_TRIGGER] }]);
  });

  it('should send nothing when the user changed nothing', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockPool({ lambdaTriggers: [TOKEN_TRIGGER] });
    renderApp(providersPages.editTrigger('PreTokenGeneration'));

    // Act
    await user.click(await screen.findByRole('button', { name: 'Save changes' }));

    // Assert
    await screen.findByRole('table', { name: 'Lambda triggers' });
    expect(
      getRequestBodies(fetchMock, 'PUT', providersApiUrls.lambdaTrigger('PreTokenGeneration')),
    ).toEqual([]);
  });

  it('should save over a trigger that was removed elsewhere only on a second try', async () => {
    // Arrange
    const user = userEvent.setup();
    const url = providersApiUrls.lambdaTrigger('PreTokenGeneration');
    const poolWith = (lambdaTriggers: LambdaTrigger[]) => ({
      userPool: createUserPoolDetail({ lambdaTriggers }),
    });
    const fetchMock = mockPool(
      {},
      changedElsewhere({
        read: cognitoApiUrls.userPool(),
        save: `PUT ${url}`,
        before: poolWith([TOKEN_TRIGGER]),
        after: poolWith([]),
      }),
    );
    renderApp(providersPages.editTrigger('PreTokenGeneration'));

    // Act
    await user.click(await screen.findByRole('radio', { name: /^Basic features$/ }));
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(
      await screen.findByText(
        'The Pre token generation Lambda trigger changed since you opened this page',
      ),
    ).toBeVisible();
    expect(screen.getByRole('radio', { name: /^Basic features$/ })).toBeChecked();
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(await screen.findByText('Pre token generation Lambda trigger updated.')).toBeVisible();
    const attachment = { lambdaArn: OTHER_FUNCTION_ARN, lambdaVersion: 'V1_0' };
    expect(getRequestBodies(fetchMock, 'PUT', url)).toEqual([
      { ...attachment, loaded: [TOKEN_TRIGGER] },
      { ...attachment, loaded: [] },
    ]);
  });

  it('should show a function that is not listed by the name in its ARN', async () => {
    // Arrange
    mockPool({
      lambdaTriggers: [
        {
          trigger: 'PreSignUp',
          lambdaArn: 'arn:aws:lambda:us-east-1:000000000000:function:gone',
          lambdaVersion: null,
        },
      ],
    });

    // Act
    renderApp(providersPages.editTrigger('PreSignUp'));

    // Assert
    expect(await screen.findByRole('button', { name: /gone/ })).toBeInTheDocument();
  });

  it('should say the trigger is not attached', async () => {
    // Arrange
    mockPool();

    // Act
    renderApp(providersPages.editTrigger('UserMigration'));

    // Assert
    expect(await screen.findByText('Lambda trigger not found')).toBeInTheDocument();
  });
});
