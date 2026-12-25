import { type GuidePlatform, type GuideValues, singleQuoted } from './guide-types';

const TOKEN_REQUEST_NOTE =
  'The emulator refuses requests that a web page sends from another site, which AWS accepts. ' +
  'When the browser shows {"error":"invalid_request"} instead of the sign-in page, select the address bar and press Enter. ' +
  'For the tokens, let your development server forward the token endpoint without the Origin header.';

function signOutUrlCode(values: GuideValues): string {
  return `${singleQuoted(`${values.domainUrl}/logout?`)} +
    new URLSearchParams({
      client_id: ${singleQuoted(values.clientId)},
      logout_uri: ${singleQuoted(values.signOutUrl)},
    })`;
}

/** The settings of oidc-client-ts, which react-oidc-context hands on to it. */
function oidcClientSettings(values: GuideValues): string {
  return `  authority: ${singleQuoted(values.issuer)},
  metadata: {
    issuer: ${singleQuoted(values.issuer)},
    jwks_uri: ${singleQuoted(values.signingKeysUrl)},
    authorization_endpoint: ${singleQuoted(`${values.domainUrl}/oauth2/authorize`)},
    token_endpoint: ${singleQuoted(`${values.domainUrl}/oauth2/token`)},
    userinfo_endpoint: ${singleQuoted(`${values.domainUrl}/oauth2/userInfo`)},
  },
  client_id: ${singleQuoted(values.clientId)},
  redirect_uri: ${singleQuoted(values.returnUrl)},
  response_type: 'code',
  scope: ${singleQuoted(values.scopes.join(' '))},`;
}

function reactSetup(values: GuideValues): string {
  return `import { createRoot } from 'react-dom/client';
import { AuthProvider } from 'react-oidc-context';

import App from './App';

const oidcConfig = {
${oidcClientSettings(values)}
};

createRoot(document.getElementById('root')).render(
  <AuthProvider {...oidcConfig}>
    <App />
  </AuthProvider>,
);
`;
}

function reactCode(values: GuideValues): string {
  return `import { useAuth } from 'react-oidc-context';

export default function App() {
  const auth = useAuth();

  async function signOut() {
    await auth.removeUser();
    window.location.href = ${signOutUrlCode(values)};
  }

  if (auth.isLoading) return <p>Loading...</p>;
  if (auth.error) return <p>Sign-in failed: {auth.error.message}</p>;
  if (!auth.isAuthenticated) {
    return <button onClick={() => auth.signinRedirect()}>Sign in</button>;
  }
  return (
    <>
      <p>Hello {auth.user.profile.email}</p>
      <button onClick={signOut}>Sign out</button>
    </>
  );
}
`;
}

function angularCode(values: GuideValues): string {
  return `import { Component, inject, OnInit } from '@angular/core';
import { bootstrapApplication } from '@angular/platform-browser';
import { provideHttpClient } from '@angular/common/http';
import { OidcSecurityService, provideAuth } from 'angular-auth-oidc-client';

@Component({
  selector: 'app-root',
  template: \`
    @if (oidc.authenticated().isAuthenticated) {
      <p>Hello {{ oidc.userData().userData?.email }}</p>
      <button (click)="signOut()">Sign out</button>
    } @else {
      <button (click)="oidc.authorize()">Sign in</button>
    }
  \`,
})
export class App implements OnInit {
  protected readonly oidc = inject(OidcSecurityService);

  ngOnInit(): void {
    this.oidc.checkAuth().subscribe();
  }

  signOut(): void {
    this.oidc.logoffLocal();
    window.location.href = ${signOutUrlCode(values)};
  }
}

bootstrapApplication(App, {
  providers: [
    provideHttpClient(),
    provideAuth({
      config: {
        authority: ${singleQuoted(values.issuer)},
        authWellknownEndpoints: {
          issuer: ${singleQuoted(values.issuer)},
          jwksUri: ${singleQuoted(values.signingKeysUrl)},
          authorizationEndpoint: ${singleQuoted(`${values.domainUrl}/oauth2/authorize`)},
          tokenEndpoint: ${singleQuoted(`${values.domainUrl}/oauth2/token`)},
          userInfoEndpoint: ${singleQuoted(`${values.domainUrl}/oauth2/userInfo`)},
        },
        clientId: ${singleQuoted(values.clientId)},
        redirectUrl: ${singleQuoted(values.returnUrl)},
        responseType: 'code',
        scope: ${singleQuoted(values.scopes.join(' '))},
      },
    }),
  ],
});
`;
}

function javascriptCode(values: GuideValues): string {
  return `import { UserManager } from 'oidc-client-ts';

const userManager = new UserManager({
${oidcClientSettings(values)}
});

export function signIn() {
  return userManager.signinRedirect();
}

/** Call this on the page of the return URL. */
export async function completeSignIn() {
  const user = await userManager.signinCallback();
  return user.profile;
}

export async function signOut() {
  await userManager.removeUser();
  window.location.href = ${signOutUrlCode(values)};
}
`;
}

/** Browser code cannot keep a secret, so these use the code flow with a proof key (PKCE). */
export const BROWSER_PLATFORMS: readonly GuidePlatform[] = [
  {
    id: 'react',
    label: 'React',
    description: 'react-oidc-context.',
    steps: (values) => [
      { title: 'Install the packages', code: 'npm install oidc-client-ts react-oidc-context' },
      { title: 'Configure the sign-in in main.jsx', code: reactSetup(values) },
      { title: 'Add the buttons to App.jsx', code: reactCode(values) },
    ],
    emulatorNote: () => TOKEN_REQUEST_NOTE,
  },
  {
    id: 'angular',
    label: 'Angular',
    description: 'angular-auth-oidc-client.',
    steps: (values) => [
      { title: 'Install the package', code: 'npm install angular-auth-oidc-client' },
      { title: 'Add the code to main.ts', code: angularCode(values) },
    ],
    emulatorNote: () => TOKEN_REQUEST_NOTE,
  },
  {
    id: 'javascript',
    label: 'JavaScript',
    description: 'oidc-client-ts.',
    steps: (values) => [
      { title: 'Install the package', code: 'npm install oidc-client-ts' },
      { title: 'Add the code to auth.js', code: javascriptCode(values) },
    ],
    emulatorNote: () => TOKEN_REQUEST_NOTE,
  },
];
