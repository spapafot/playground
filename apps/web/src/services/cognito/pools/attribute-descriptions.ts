import type { StandardAttribute } from './pools-types';

/** What the console says about each attribute in the list of required attributes. */
export const ATTRIBUTE_DESCRIPTIONS: Record<StandardAttribute, string> = {
  address: "User's preferred postal address.",
  birthdate: "User's birthday, represented as an ISO 8601:2004 [ISO8601-2004] YYYY-MM-DD format.",
  email: "User's preferred email address.",
  family_name: 'Surname(s) or last name(s) of the user.',
  gender: "User's gender. Values do not need to be restricted to male or female.",
  given_name: 'Given name(s) or first name(s) of the user.',
  locale: "User's locale, represented as a BCP47 language tag.",
  middle_name: 'Middle name(s) of the user.',
  name: "User's full name in displayable form including all name parts.",
  nickname: 'Casual name of the user that may or may not be the same as the given_name.',
  phone_number:
    "User's preferred telephone number. E.164 is recommended as the format of this Claim",
  picture: "URL of the user's profile picture. URL ideally refers to an image file.",
  preferred_username: 'Shorthand name by which the user wishes to be referred to.',
  profile: "URL of the user's profile page.",
  updated_at: "Time the user's information was last updated, UTC timestamp",
  website: "URL of the user's Web page or blog.",
  zoneinfo: "String from zoneinfo time zone database for the user's time zone, i.e, Europe/Paris.",
};
