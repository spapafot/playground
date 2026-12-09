/** The sample code of the All apps landing page, as the console shows it (2026-12-08). */

export const DATA_RESOURCE_CODE = `const schema = a.schema({
  Chat: a.model({
    name: a.string(),
    message: a.hasMany('Message', 'chatId')
  }),
  Message: a.model({
    text: a.string(),
    chatId: a.id(),
    chat: a.belongsTo('Chat', 'chatId')
  })
}).authorization(allow => [allow.authenticated()]);`;

export const APP_CODE = `// generate your data client using the Schema from your backend
const client = generateClient<Schema>();

// list all messages
const { data } = await client.models.Message.list();

// create a new message
const { errors, data: newMessage } = await
  client.models.Message.create({
    text: 'My message text'
  })`;

export const BACKEND_CODE = `import * as sns from 'aws-cdk-lib/aws-sns';
import * as sqs from 'aws-cdk-lib/aws-sqs';
import { defineBackend } from '@aws-amplify/backend';
import { auth } from './auth/resource';
import { data } from './data/resource';
const backend = defineBackend({
  auth,
  data
});
const customResourceStack = backend.createStack('MyCustomResources');
new sqs.Queue(customResourceStack, 'CustomQueue');
new sns.Topic(customResourceStack, 'CustomTopic');`;
