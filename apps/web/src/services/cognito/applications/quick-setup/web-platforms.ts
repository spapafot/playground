import {
  type GuidePlatform,
  type GuideValues,
  literal,
  shellQuoted,
  singleQuoted,
} from './guide-types';

/** A redirect from the application counts as a request from another site. */
const SIGN_IN_NOTE =
  'The emulator refuses to open its sign-in page from another site: when the browser shows {"error":"invalid_request"} after "Sign in" or "Sign out", select the address bar and press Enter.';
const DEFAULT_PORT = '3000';
const DEFAULT_CALLBACK_PATH = '/callback';

const HOME_PATH = '/';

/** The path and the port that the example has to serve for the return URL. */
function returnRoute(returnUrl: string): { path: string; port: string } {
  if (!URL.canParse(returnUrl)) return { path: DEFAULT_CALLBACK_PATH, port: DEFAULT_PORT };
  const { pathname, port } = new URL(returnUrl);
  return { path: pathname, port: port || DEFAULT_PORT };
}

interface ExampleRoutes {
  /** The path of the return URL, or null when the home page is the return URL. */
  callback: string | null;
  signIn: string;
  signOut: string;
}

/** A path can have one route only, and the return URL is the user's own choice. */
function exampleRoutes(returnUrl: string): ExampleRoutes {
  const { path } = returnRoute(returnUrl);
  return {
    callback: path === HOME_PATH ? null : path,
    signIn: path === '/login' ? '/start-sign-in' : '/login',
    signOut: path === '/logout' ? '/start-sign-out' : '/logout',
  };
}

const HOME_AS_RETURN_URL_NODE = `  // The return URL is this page, and only the answer of the sign-in page has a state
  if (request.query.state) return completeSignIn(request, response, next);

`;

function nodeCode(values: GuideValues): string {
  const { port } = returnRoute(values.returnUrl);
  const { callback, signIn, signOut } = exampleRoutes(values.returnUrl);
  return `const express = require('express');
const session = require('express-session');
const { Issuer, generators } = require('openid-client');

const REDIRECT_URI = ${singleQuoted(values.returnUrl)};
const DOMAIN_URL = ${singleQuoted(values.domainUrl)};
const CLIENT_ID = ${singleQuoted(values.clientId)};

const issuer = new Issuer({
  issuer: ${singleQuoted(values.issuer)},
  jwks_uri: ${singleQuoted(values.signingKeysUrl)},
  authorization_endpoint: \`\${DOMAIN_URL}/oauth2/authorize\`,
  token_endpoint: \`\${DOMAIN_URL}/oauth2/token\`,
  userinfo_endpoint: \`\${DOMAIN_URL}/oauth2/userInfo\`,
});
const client = new issuer.Client({
  client_id: CLIENT_ID,
  client_secret: process.env.COGNITO_CLIENT_SECRET,
  redirect_uris: [REDIRECT_URI],
  response_types: ['code'],
});

const app = express();
app.use(
  session({ secret: process.env.SESSION_SECRET, resave: false, saveUninitialized: false }),
);

function escapeHtml(text) {
  return text.replace(/[&<>"']/g, (character) => \`&#\${character.charCodeAt(0)};\`);
}

async function completeSignIn(request, response, next) {
  try {
    const { state, codeVerifier } = request.session;
    const tokens = await client.callback(REDIRECT_URI, client.callbackParams(request), {
      state,
      code_verifier: codeVerifier,
    });
    request.session.user = await client.userinfo(tokens);
    response.redirect('/');
  } catch (error) {
    next(error);
  }
}

app.get('/', (request, response${callback ? '' : ', next'}) => {
${callback ? '' : HOME_AS_RETURN_URL_NODE}  const { user } = request.session;
  response.send(
    user
      ? \`Hello \${escapeHtml(user.email)}. <a href="${signOut}">Sign out</a>\`
      : '<a href="${signIn}">Sign in</a>',
  );
});

app.get('${signIn}', (request, response) => {
  const state = generators.state();
  const codeVerifier = generators.codeVerifier();
  Object.assign(request.session, { state, codeVerifier });
  response.redirect(
    client.authorizationUrl({
      scope: ${singleQuoted(values.scopes.join(' '))},
      state,
      code_challenge: generators.codeChallenge(codeVerifier),
      code_challenge_method: 'S256',
    }),
  );
});

${callback ? `app.get(${singleQuoted(callback)}, completeSignIn);\n\n` : ''}app.get('${signOut}', (request, response) => {
  const query = new URLSearchParams({
    client_id: CLIENT_ID,
    logout_uri: ${singleQuoted(values.signOutUrl)},
  });
  request.session.destroy(() => response.redirect(\`\${DOMAIN_URL}/logout?\${query}\`));
});

app.listen(${port});
`;
}

const HOME_AS_RETURN_URL_PYTHON = `    # The return URL is this page, and only the answer of the sign-in page has a state
    if "state" in request.args:
        return callback()
`;

function pythonCode(values: GuideValues): string {
  const { port } = returnRoute(values.returnUrl);
  const { callback, signIn, signOut } = exampleRoutes(values.returnUrl);
  return `import os
from urllib.parse import urlencode

from flask import Flask, redirect, request, session
from markupsafe import escape
from requests_oauthlib import OAuth2Session

REDIRECT_URI = ${literal(values.returnUrl)}
DOMAIN_URL = ${literal(values.domainUrl)}
CLIENT_ID = ${literal(values.clientId)}
SCOPE = ${literal(values.scopes.join(' '))}

app = Flask(__name__)
app.secret_key = os.environ["SESSION_SECRET"]


@app.route("/")
def index():
${callback ? '' : HOME_AS_RETURN_URL_PYTHON}    user = session.get("user")
    if user is None:
        return '<a href="${signIn}">Sign in</a>'
    return f'Hello {escape(user["email"])}. <a href="${signOut}">Sign out</a>'


@app.route("${signIn}")
def login():
    cognito = OAuth2Session(CLIENT_ID, redirect_uri=REDIRECT_URI, scope=SCOPE)
    url, session["state"] = cognito.authorization_url(f"{DOMAIN_URL}/oauth2/authorize")
    return redirect(url)


${callback ? `@app.route(${literal(callback)})\n` : ''}def callback():
    cognito = OAuth2Session(CLIENT_ID, redirect_uri=REDIRECT_URI, state=session.pop("state", ""))
    cognito.fetch_token(
        f"{DOMAIN_URL}/oauth2/token",
        code=request.args.get("code"),
        state=request.args.get("state"),
        client_secret=os.environ["COGNITO_CLIENT_SECRET"],
    )
    session["user"] = cognito.get(f"{DOMAIN_URL}/oauth2/userInfo").json()
    return redirect("/")


@app.route("${signOut}")
def logout():
    session.clear()
    query = urlencode({"client_id": CLIENT_ID, "logout_uri": ${literal(values.signOutUrl)}})
    return redirect(f"{DOMAIN_URL}/logout?{query}")


if __name__ == "__main__":
    app.run(port=${port})
`;
}

/** Pages that the Java example or Spring Security itself serves. */
const SPRING_PATHS = [HOME_PATH, '/login', '/logout'];

function springConfiguration(values: GuideValues): string {
  return `server:
  port: ${returnRoute(values.returnUrl).port}
spring:
  security:
    oauth2:
      client:
        registration:
          cognito:
            client-id: ${literal(values.clientId)}
            client-secret: \${COGNITO_CLIENT_SECRET}
            authorization-grant-type: authorization_code
            redirect-uri: ${literal(values.returnUrl)}
            scope: ${literal(values.scopes.join(','))}
        provider:
          cognito:
            authorization-uri: ${literal(`${values.domainUrl}/oauth2/authorize`)}
            token-uri: ${literal(`${values.domainUrl}/oauth2/token`)}
            user-info-uri: ${literal(`${values.domainUrl}/oauth2/userInfo`)}
            jwk-set-uri: ${literal(values.signingKeysUrl)}
            user-name-attribute: sub
`;
}

function springCode(values: GuideValues): string {
  return `import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.web.SecurityFilterChain;

@Configuration
public class SecurityConfiguration {
  @Bean
  SecurityFilterChain securityFilterChain(HttpSecurity http) throws Exception {
    return http
        .authorizeHttpRequests(
            requests -> requests.requestMatchers("/").permitAll().anyRequest().authenticated())
        .oauth2Login(
            login ->
                login.redirectionEndpoint(
                    endpoint -> endpoint.baseUri(${literal(returnRoute(values.returnUrl).path)})))
        .build();
  }
}
`;
}

/** An application on a web server keeps the client secret, so it reads it from its environment. */
export const WEB_PLATFORMS: readonly GuidePlatform[] = [
  {
    id: 'nodejs',
    label: 'Node.js',
    description: 'Express with openid-client.',
    steps: (values) => [
      {
        title: 'Install the packages',
        code: 'npm install express express-session openid-client@5',
      },
      { title: 'Add the code to app.js', code: nodeCode(values) },
      {
        title: 'Start the application',
        text: 'The example reads the client secret and a random session secret from the environment.',
        code: `NODE_EXTRA_CA_CERTS=${shellQuoted(values.caCertificatePath)} \\
COGNITO_CLIENT_SECRET='<client secret>' SESSION_SECRET='<random text>' node app.js`,
      },
    ],
    emulatorNote: () =>
      `NODE_EXTRA_CA_CERTS makes Node.js trust the certificate of the emulator. Leave it out for AWS. ${SIGN_IN_NOTE}`,
  },
  {
    id: 'python',
    label: 'Python',
    description: 'Flask with Requests-OAuthlib.',
    steps: (values) => [
      { title: 'Install the packages', code: 'pip install flask requests-oauthlib' },
      { title: 'Add the code to app.py', code: pythonCode(values) },
      {
        title: 'Start the application',
        text: 'The example reads the client secret and a random session secret from the environment.',
        code: `REQUESTS_CA_BUNDLE=${shellQuoted(values.caCertificatePath)} \\
COGNITO_CLIENT_SECRET='<client secret>' SESSION_SECRET='<random text>' python app.py`,
      },
    ],
    emulatorNote: () =>
      `REQUESTS_CA_BUNDLE makes Python trust the certificate of the emulator. Leave it out for AWS. ${SIGN_IN_NOTE}`,
  },
  {
    id: 'java',
    label: 'Java',
    description: 'Spring Boot with Spring Security.',
    steps: (values) => [
      {
        title: 'Add the dependencies to build.gradle',
        code: `implementation 'org.springframework.boot:spring-boot-starter-web'
implementation 'org.springframework.boot:spring-boot-starter-oauth2-client'`,
      },
      { title: 'Configure the client in application.yml', code: springConfiguration(values) },
      {
        title: 'Add the security configuration',
        text: SPRING_PATHS.includes(returnRoute(values.returnUrl).path)
          ? 'Spring Security takes every request to the return URL for the end of a sign-in, and this return URL is also a page of the application. Give the app client a return URL with a path of its own, such as /callback.'
          : undefined,
        code: springCode(values),
      },
      {
        title: 'Start the application',
        text: 'The example reads the client secret from the environment.',
        code: `keytool -importcert -noprompt -alias emulator -file ${shellQuoted(values.caCertificatePath)} \\
  -keystore emulator.p12 -storetype PKCS12 -storepass changeit
JAVA_TOOL_OPTIONS='-Djavax.net.ssl.trustStore=emulator.p12 -Djavax.net.ssl.trustStorePassword=changeit' \\
COGNITO_CLIENT_SECRET='<client secret>' ./gradlew bootRun`,
      },
    ],
    emulatorNote: () =>
      'The example is for AWS. Spring Security refuses the ID tokens of the emulator, which leaves out the nonce of the sign-in request. The trust store makes Java trust the certificate of the emulator; leave it out for AWS.',
  },
];
