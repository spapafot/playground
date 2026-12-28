/** Shapes of the users, groups and import job responses; mirrors the API's users-groups services. */

export interface UserAttribute {
  name: string;
  value: string;
}

export type UserStatus =
  | 'UNCONFIRMED'
  | 'CONFIRMED'
  | 'ARCHIVED'
  | 'COMPROMISED'
  | 'UNKNOWN'
  | 'RESET_REQUIRED'
  | 'FORCE_CHANGE_PASSWORD'
  | 'EXTERNAL_PROVIDER';

export interface CognitoUser {
  userName: string;
  /** Equal to the user name in pools that sign in with email or phone number. */
  sub: string | null;
  email: string | null;
  /** Null when the user has no email_verified attribute. */
  emailVerified: boolean | null;
  phoneNumber: string | null;
  phoneNumberVerified: boolean | null;
  userStatus: UserStatus;
  enabled: boolean;
  createdDate: string | null;
  lastModifiedDate: string | null;
  /** Every attribute, sub included, sorted by name. */
  attributes: UserAttribute[];
}

/** One active sign-in. Cognito lists them only while the user pool tracks sessions. */
export interface UserSession {
  sessionId: string;
  /** SSO: the browser session of managed login. TOKEN: the tokens that an app client got. */
  type: 'SSO' | 'TOKEN';
  /** The emulator names none for an SSO session. */
  clientId: string | null;
  createdDate: string | null;
  lastActiveDate: string | null;
}

export interface UserDevice {
  deviceKey: string;
  deviceName: string | null;
  isRemembered: boolean;
  createdDate: string | null;
  lastModifiedDate: string | null;
  lastAuthenticatedDate: string | null;
  attributes: UserAttribute[];
}

export type EventFeedback = 'Valid' | 'Invalid';

export interface UserAuthEvent {
  eventId: string;
  eventType: string | null;
  creationDate: string | null;
  eventResponse: string | null;
  riskDecision: string | null;
  riskLevel: string | null;
  compromisedCredentialsDetected: boolean;
  challenges: { name: string; response: string }[];
  ipAddress: string | null;
  deviceName: string | null;
  city: string | null;
  country: string | null;
  feedback: { value: string; provider: string; date: string | null } | null;
}

export interface UserAuthEventPage {
  authEvents: UserAuthEvent[];
  nextToken: string | null;
}

/** The attributes ListUsers can filter by; the API turns them into a Filter expression. */
export type UserFilterProperty =
  | 'username'
  | 'email'
  | 'phone_number'
  | 'name'
  | 'given_name'
  | 'family_name'
  | 'preferred_username'
  | 'sub'
  | 'status'
  | 'cognito:user_status';

export interface UserFilter {
  property: UserFilterProperty;
  value: string;
}

export interface CreateUserInput {
  userName: string;
  email?: string;
  emailVerified?: boolean;
  phoneNumber?: string;
  phoneNumberVerified?: boolean;
  invitation: 'NONE' | 'EMAIL';
  /** Left out, Cognito generates the temporary password. */
  temporaryPassword?: string;
}

export interface UserAttributeChanges {
  attributes: UserAttribute[];
  removedAttributeNames: string[];
  /** The email address and phone number that the form was opened with, with their verification. */
  loaded: UserAttribute[];
}

export type UserAction = 'disable' | 'enable' | 'reset-password' | 'confirm' | 'global-sign-out';

export interface CognitoGroup {
  groupName: string;
  description: string | null;
  roleArn: string | null;
  precedence: number | null;
  creationDate: string | null;
  lastModifiedDate: string | null;
}

export interface CreateGroupInput {
  groupName: string;
  description?: string;
  roleArn?: string;
  precedence?: number;
}

/** The emulator keeps the role and precedence when they are left out; neither can be removed. */
export interface UpdateGroupInput {
  description?: string;
  roleArn?: string;
  precedence?: number;
}

export type ImportJobStatus =
  | 'Created'
  | 'Pending'
  | 'InProgress'
  | 'Stopping'
  | 'Expired'
  | 'Stopped'
  | 'Failed'
  | 'Succeeded';

export type PasswordHashingAlgorithm = 'ARGON2ID' | 'BCRYPT' | 'PBKDF2_SHA256' | 'SCRYPT';

export interface UserImportJob {
  jobId: string;
  jobName: string;
  status: ImportJobStatus;
  cloudWatchLogsRoleArn: string | null;
  creationDate: string | null;
  startDate: string | null;
  completionDate: string | null;
  completionMessage: string | null;
  importedUsers: number;
  skippedUsers: number;
  failedUsers: number;
  /** BCRYPT, ARGON2ID, ...; null when the job imports no password hashes. */
  passwordHashingAlgorithm: string | null;
}

export interface CreateImportJobInput {
  jobName: string;
  cloudWatchLogsRoleArn: string;
  /** The CSV file's text. */
  csv: string;
  /** Left out, the CSV holds no password hashes. */
  passwordHashingAlgorithm?: PasswordHashingAlgorithm;
}

export interface IamRoleOption {
  roleName: string;
  arn: string;
}
