import {
  type GuidePlatform,
  type GuideValues,
  literal,
  shellQuoted,
  singleQuoted,
} from './guide-types';

/** cURL on Windows does not match an IP address with the names of a certificate. */
function withHostName(url: string): string {
  return url.replace('//127.0.0.1', '//localhost');
}

function nodeCode(values: GuideValues): string {
  return `const credentials = [${singleQuoted(values.clientId)}, process.env.COGNITO_CLIENT_SECRET].join(':');

const response = await fetch(${singleQuoted(`${values.domainUrl}/oauth2/token`)}, {
  method: 'POST',
  headers: { Authorization: \`Basic \${btoa(credentials)}\` },
  body: new URLSearchParams({
    grant_type: 'client_credentials',
    scope: ${singleQuoted(values.scopes.join(' '))},
  }),
});
if (!response.ok) throw new Error(\`The token request failed: \${await response.text()}\`);

const { access_token: accessToken, expires_in: expiresIn } = await response.json();
console.log(\`Got an access token of \${accessToken.length} characters for \${expiresIn} seconds.\`);
`;
}

function pythonCode(values: GuideValues): string {
  return `import os

import requests

response = requests.post(
    ${literal(`${values.domainUrl}/oauth2/token`)},
    auth=(${literal(values.clientId)}, os.environ["COGNITO_CLIENT_SECRET"]),
    data={
        "grant_type": "client_credentials",
        "scope": ${literal(values.scopes.join(' '))},
    },
    timeout=10,
)
response.raise_for_status()
token = response.json()
print(f"Got an access token for {token['expires_in']} seconds.")
`;
}

/** The application asks for a token with its own secret; there is no user and no sign-in page. */
export const MACHINE_PLATFORMS: readonly GuidePlatform[] = [
  {
    id: 'curl',
    label: 'cURL',
    description: 'A single request from a terminal.',
    steps: (values) => [
      {
        title: 'Request an access token',
        code: `COGNITO_CLIENT_SECRET='<client secret>'
curl --cacert ${shellQuoted(values.caCertificatePath)} \\
  --user "${values.clientId}:$COGNITO_CLIENT_SECRET" \\
  --data-urlencode 'grant_type=client_credentials' \\
  --data-urlencode 'scope=${values.scopes.join(' ')}' \\
  '${withHostName(values.domainUrl)}/oauth2/token'`,
      },
    ],
    emulatorNote: () =>
      '--cacert makes cURL trust the certificate of the emulator. Leave it out for AWS.',
  },
  {
    id: 'nodejs',
    label: 'Node.js',
    description: 'The built-in fetch.',
    steps: (values) => [
      { title: 'Add the code to token.mjs', code: nodeCode(values) },
      {
        title: 'Run it',
        code: `NODE_EXTRA_CA_CERTS=${shellQuoted(values.caCertificatePath)} \\
COGNITO_CLIENT_SECRET='<client secret>' node token.mjs`,
      },
    ],
    emulatorNote: () =>
      'NODE_EXTRA_CA_CERTS makes Node.js trust the certificate of the emulator. Leave it out for AWS.',
  },
  {
    id: 'python',
    label: 'Python',
    description: 'Requests.',
    steps: (values) => [
      { title: 'Install the package', code: 'pip install requests' },
      { title: 'Add the code to token_request.py', code: pythonCode(values) },
      {
        title: 'Run it',
        code: `REQUESTS_CA_BUNDLE=${shellQuoted(values.caCertificatePath)} \\
COGNITO_CLIENT_SECRET='<client secret>' python token_request.py`,
      },
    ],
    emulatorNote: () =>
      'REQUESTS_CA_BUNDLE makes Python trust the certificate of the emulator. Leave it out for AWS.',
  },
];
