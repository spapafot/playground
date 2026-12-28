import type { ServiceHelp } from '../topic-help';

export const help: ServiceHelp = {
  documentationUrl: 'https://docs.aws.amazon.com/secretsmanager/latest/userguide/intro.html',
  topics: {
    'Secret type': `
      The type decides which fields the secret has. For databases, Secrets Manager knows the fields
      that its rotation functions need. For anything else, such as an API key, choose Other type of
      secret.
    `,
    Credentials: `
      The user name and the password that the secret stores. Secrets Manager does not change them in
      the database when you create the secret: they have to be right already.
    `,
    Database: `
      The database that these credentials belong to. Its address, port and engine are stored in the
      secret, so that an application needs only the secret to connect.
    `,
    'Encryption key': `
      Secrets Manager encrypts the value of the secret with this AWS KMS key. The key
      aws/secretsmanager costs nothing extra. Choose your own key when another account has to read
      the secret.
    `,
    'Secret name and description': `
      The name identifies the secret and can contain slashes, for example prod/app/db. It cannot be
      changed later. Do not put a secret value in the name or the description, because they are not
      encrypted.
    `,
    'Secret value': `
      The part of the secret that is encrypted. A change creates a new version with the label
      AWSCURRENT, and the old version keeps the label AWSPREVIOUS.

      Applications that keep the value in memory use the old one until they read it again.
    `,
    'Key/value pairs': `
      Secrets Manager stores the pairs as one JSON object. Use the Plaintext tab for a value that is
      not JSON.
    `,
    'Resource permissions': `
      A JSON policy on the secret that says who may use it. You need it to share the secret with
      another account. It applies next to the IAM policies of the caller.
    `,
    'Replicate secret': `
      Copies the secret to other Regions and keeps the copies up to date. An application in another
      Region can then read the secret there.
    `,
    'Configure automatic rotation': `
      Rotation replaces the secret on a schedule, without a person who knows the password. For most
      types of secrets, a Lambda function changes the value both in the secret and in the database
      or service.
    `,
    'Secret versions': `
      Every change of the value makes a new version. A staging label says which one is in use:
      AWSCURRENT is the version that applications get, AWSPREVIOUS the one before it, and
      AWSPENDING the one that a rotation is making.
    `,
    'Rotation configuration': `
      Whether Secrets Manager rotates the secret by itself, when it does so and with which Lambda
      function. Choose Edit rotation to turn it on or to change the schedule.
    `,
    'Rotation schedule': `
      Set how often the secret is rotated, as a simple interval or as a schedule expression. The
      window is the time in which the rotation may start.
    `,
    'Rotation function': `
      The Lambda function that creates the new value, sets it in the database or service, tests it
      and makes it the current version.
    `,
    'Lambda rotation function': `
      The Lambda function that creates the new value, sets it in the database or service, tests it
      and makes it the current version.

      Secrets Manager needs permission to call the function, and the function needs access to the
      secret and to the database.
    `,
    'Rotation strategy': `
      Single user changes the password of the one user in the secret. For a short moment,
      connections with the old password can fail.

      Alternating users switches between two users, so that one of them always works. It needs a
      second secret with the credentials of a user that may create users and change passwords.
    `,
    'Edit statement': `
      A statement of the policy allows or denies actions for principals, and can have conditions.
      Choose the actions from the list, or edit the JSON.
    `,
  },
};
