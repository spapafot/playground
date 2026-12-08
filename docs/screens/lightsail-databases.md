# Amazon Lightsail databases (area spec)

The databases area of the Lightsail console: the Databases page, Create a database and the database page, plus the database snapshot API the snapshots area builds on. `lightsail.md` holds the shared chrome, the captured "Databases" empty state and "Create a database" form, and the emulator behaviour of the whole service; this file adds what was built without a capture and what the build found. Labels marked "(convention)" were not captured.

## Routes

| Route                         | Page                                                                                                   |
| ----------------------------- | ------------------------------------------------------------------------------------------------------ |
| `/lightsail/databases`        | Databases (cards; captured empty state)                                                                |
| `/lightsail/databases/create` | Create a database; `?snapshot=<name>` creates from a database snapshot                                 |
| `/lightsail/databases/:name`  | Database page, tab in `?tab=` (default `connect`; `networking`, `snapshots`, `logs`, `tags`, `delete`) |

## API routes (`/api/lightsail`)

| Method and path                                            | Emulator operations                                                                                                        | Answer                                                                                                 |
| ---------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| `GET /databases`                                           | GetRelationalDatabases (every page)                                                                                        | `{ databases }` (DatabaseSummary)                                                                      |
| `POST /databases`                                          | CreateRelationalDatabase, or CreateRelationalDatabaseFromSnapshot when `snapshotName` is given; then GetRelationalDatabase | 201 `{ database }`                                                                                     |
| `GET /databases/:name`                                     | GetRelationalDatabase                                                                                                      | `{ database }`; 404 when missing                                                                       |
| `PATCH /databases/:name`                                   | UpdateRelationalDatabase with `applyImmediately`                                                                           | 204                                                                                                    |
| `DELETE /databases/:name`                                  | DeleteRelationalDatabase                                                                                                   | 204; body `{ skipFinalSnapshot: true }` or `{ finalSnapshotName }` (exactly one)                       |
| `POST /databases/:name/start`, `/stop`, `/reboot`          | StartRelationalDatabase, StopRelationalDatabase, RebootRelationalDatabase                                                  | 204; a state that does not allow it is 409 with the emulator's message                                 |
| `GET /databases/:name/password?version=`                   | GetRelationalDatabaseMasterUserPassword (`CURRENT` default, `PREVIOUS`)                                                    | `{ password: { value, createdAt } }` with `Cache-Control: no-store`; PREVIOUS before any change is 404 |
| `GET /databases/:name/events`                              | GetRelationalDatabaseEvents, `durationInMinutes` 20160 (the maximum), every page                                           | `{ events: [{ createdAt, message, categories }] }`, oldest first                                       |
| `GET /databases/:name/log-streams`                         | GetRelationalDatabaseLogStreams                                                                                            | `{ logStreams }` (full names)                                                                          |
| `GET /databases/:name/log-events?stream=&token=`           | GetRelationalDatabaseLogEvents (`startFromHead` without a token, else `pageToken`)                                         | `{ events, nextForwardToken, nextBackwardToken }`                                                      |
| `POST /databases/:name/snapshots`                          | CreateRelationalDatabaseSnapshot, GetRelationalDatabaseSnapshot                                                            | 201 `{ snapshot }`; body `{ snapshotName, tags? }`                                                     |
| `GET /database-snapshots`, `GET /database-snapshots/:name` | GetRelationalDatabaseSnapshots (every page), GetRelationalDatabaseSnapshot                                                 | `{ snapshots }`, `{ snapshot }` (DatabaseSnapshotSummary)                                              |
| `DELETE /database-snapshots/:name`                         | DeleteRelationalDatabaseSnapshot                                                                                           | 204; 404 when missing                                                                                  |

Tags use the shared `PUT /tags/:resourceName`; the plans and versions come from `/catalog/database-bundles` and `/catalog/database-blueprints`.

- **DatabaseSummary:** name, ARN, created, location (zone), engine, engine version, blueprint and bundle ids, CPU, RAM and disk, state, secondary zone (High Availability plans), master user name, master database name, `endpoint` (`address` 127.0.0.1 when the emulator answers 0.0.0.0, `port`, `emulatorAddress` as answered; null while creating), public mode, backup retention, backup and maintenance windows, latest restorable time, CA certificate, tags. The password is never part of it.
- **DatabaseSnapshotSummary:** name, ARN, created, location, engine and version, size in GB, state, the source database's name, ARN, bundle and blueprint, tags.
- **Validation** (zod, before the emulator): resource and snapshot names as `resourceNameSchema`; master user name and database name start with a letter, then letters, digits and underscores (63 / 64 at most; the emulator checks the per-engine limits); passwords 8 to 128 printable ASCII characters without a space, `/`, `"` or `@`; a zone must name a zone of the configured Region; a new database needs `blueprintId`, `bundleId`, `masterUsername` and `masterDatabaseName`, and a snapshot copy refuses those four (it keeps the snapshot's); PATCH needs at least one change and refuses a rotation together with a new password; backup windows `hh24:mi-hh24:mi`, maintenance windows `ddd:hh24:mi-ddd:hh24:mi`.
- Left out, as `lightsail.md` says: point-in-time restore (refused by the emulator), parameters (no console page) and metrics.

## Databases (built without a capture, except the empty state)

- Header as captured: the greeting h1 and the filter "Filter by name, location, tag, or type". With databases a primary "Create database" sits on the right of the h1; while filtering the filter shows "1 match" / "<n> matches".
- Empty state as captured: h2 "You have no databases right now.", "Create a database and get started!", link "Create database".
- One card per database (Cloudscape `Cards`, 1 to 3 per row), without section labels as on the console's resource cards:
  - Header: the name as a link to the database page and an actions menu (icon button "Actions for `<name>`").
  - Lines: engine and version ("MySQL 8.4.11"), plan ("1 GB RAM, 2 vCPUs, 40 GB SSD"), location ("Virginia, Zone A (us-east-1a)"), state ("Available", "Stopped", "Creating" with the status icon).
  - Menu items: "Manage" (opens the page), "Stop" or "Start" (Stop needs Available, Start needs Stopped), "Reboot" (needs Available), "Delete".
- The filter matches the name, "database", the engine name, the Region and zone (also as "Virginia, Zone A (us-east-1a)") and the tags ("key: value"). No match: "No matches" / "No database matches the filter." with "Clear filter".
- Delete from the menu: modal "Delete database `<name>`?", "Deleting `<name>` is permanent and cannot be undone.", checkbox "Create a final snapshot" (checked; "Keep a copy of the data that you can create a new database from.") with "Final snapshot name" (default `<name>-<milliseconds>`), "Cancel" and "Delete". Flash: "Successfully deleted database `<name>`." plus "Its final snapshot is `<snapshot>`." when one was taken.
- Start / Stop / Reboot flash "Database `<name>` is starting." / "is stopping." / "is rebooting."; the list polls every second while a database is creating, starting, stopping or rebooting.
- Loading, and an error alert "Failed to load databases" with "Retry".

## Create a database (captured; differences)

Everything in `lightsail.md` "Create a database" is built. Built without a capture or changed:

- **Pick your database:** engine tiles "MySQL" and "PostgreSQL" (only engines the catalog has), then one select "<engine> version" under the tiles instead of a select inside each tile (Cloudscape tiles cannot hold a control). Versions are the blueprints' `engineVersion` with `engineVersionDescription` as the option description; switching engines selects that engine's `isEngineDefault` version. Under the select: h3 "<engine> <version>" and the engine text.
- **Optional:** the two link-style buttons toggle their fields (collapsed again on a second click; hidden fields send the defaults):
  - "Specify login credentials": "Master user name" (default "dbmasteruser"; "1 to 16 letters, numbers and underscores, starting with a letter.", 63 for PostgreSQL), "Master password" ("Leave the password empty and Lightsail creates a strong one for you."; "8 to 41 printable ASCII characters. Can't contain a space, /, " or @.", 128 for PostgreSQL), "Confirm master password". An empty password sends none, so the emulator generates one.
  - "Specify the master database name": "Master database name" (default "dbmaster", 1 to 64 / 63 characters).
- **Choose your database plan:** the High Availability text is a convention (see `lightsail.md`). "Sort by:" is a select; the tiles read "$15 USD", "per month", "1 GB Memory", "2 vCPUs Processing", "40 GB SSD Storage", "100 GB Transfer". Switching tabs keeps the size (micro_2_0 <-> micro_ha_2_0). Default: the cheapest Standard plan.
- **Identify your database:** input "Database name", default "Database-1" or the first "Database-<n>" no database uses; checked as a Lightsail name and against the existing databases ("A database named `<name>` already exists.").
- **Tagging options:** one tag editor (key-only and key-value tags together).
- "Create database" checks the form, posts, and returns to Databases with "Started creating database `<name>`."; a refusal shows "Failed to create database `<name>`" with the emulator's message and keeps the form. The page has no `<form>` element: the shared location block's buttons would submit it.
- **From a snapshot** (`?snapshot=<name>`, built without a capture): "Pick your database" and "Optional" are replaced by a "Database snapshot" container ("The new database keeps the engine, user name, password and master database name of the snapshot."; Snapshot name, Engine, Source database, Size). The plan starts on the snapshot's plan; plans with less storage than the snapshot are disabled with "Not available for this snapshot". A missing snapshot shows "Snapshot not found" with "Go to Databases".

## Database page (built without a capture)

- **Header:** h1 the name; description "MySQL 8.4.11 · 1 GB RAM, 2 vCPUs, 40 GB SSD · Virginia, Zone A (us-east-1a)"; the state under it; buttons "Stop" or "Start" and "Reboot" (enabled as on the cards). The page polls while the state is transitional.
- **Not found:** warning "Database not found", "The database `<name>` does not exist in this Region." with "Go to Databases". Other errors: "Failed to load database" with "Retry".
- **Tabs:** Connect, Networking, Snapshots & backups, Logs, Tags, Delete (the console's Metrics and History tabs are left out: no metric data, and the events are on Logs).

### Connect

- Container "Connection details" with "Change password"; key-value pairs with copy buttons: "Endpoint" (`127.0.0.1:<port>`, "-" while creating), "Port", "User name", "Password" ("********" and "Show"; shown, the value with a copy button and "Hide"), "Database name".
- The password is read from `GET .../password` only after "Show", is not cached once hidden, and is never in a URL or list.
- Info alert "Connecting from this machine": "The emulator reports the endpoint as 0.0.0.0:`<port>` and serves the database on 127.0.0.1:`<port>` on this machine. Its SQL engine is the emulator's own, so some statements can behave differently from MySQL." (or PostgreSQL).
- "Change password" modal: radios "Create a strong password for me" ("Lightsail replaces the password with a new random one.") and "Specify a new password" ("New password", "Confirm new password", the engine's constraint); button "Change password"; flash "Changed the password of `<name>`.".

### Networking

- Container "Public mode", description "Public mode lets clients outside Lightsail connect to your database. When it is off, only your Lightsail resources in the same Region can connect."; toggle "Public mode", saved at once ("Public mode of `<name>` is on." / "off."); info "The emulator records the setting only: the endpoint stays reachable from this machine either way."

### Snapshots & backups

- Container "Automatic backups" ("Automatic backups run every day in the preferred backup window."; "Edit backup window"): toggle "Automatic backups" saved at once; "Preferred backup window" ("01:00-01:30 UTC"), "Latest restorable time" ("-": the emulator answers none).
- Container "Maintenance" ("Lightsail applies maintenance, such as engine patches, in the preferred maintenance window."; "Edit maintenance window"): "Preferred maintenance window". The RDS console groups the two windows the same way; the Lightsail console has no window editors (AWS sets them through the CLI).
- Edit modals "Edit backup window" / "Edit maintenance window": one input with the format ("hh24:mi-hh24:mi in UTC, at least 30 minutes, for example 03:00-03:30. It can't overlap the maintenance window." / "ddd:hh24:mi-ddd:hh24:mi in UTC, for example Tue:11:30-Tue:12:00."), checked before saving.
- Table "Manual snapshots (n)" ("Manual snapshots keep a copy of the database until you delete them."), single selection; columns Name, Created, Size, State; actions "Delete", "Create new database" (an available snapshot; opens the create form with `?snapshot=`), "Create snapshot" (primary). Empty: "No snapshots" / "Create a snapshot to keep a copy of this database." with "Create snapshot". Only snapshots whose source is this database are listed; the list polls while one is creating.
- "Create snapshot" modal: "Snapshot name" (default `<name>-<milliseconds>`), "A snapshot is a copy of the database that you can create a new database from."; flash "Started creating snapshot `<snapshot>`.". Delete: "Delete snapshot `<snapshot>`?" with "Delete"; flash "Successfully deleted snapshot `<snapshot>`.".

### Logs

- Container "Database logs" ("Choose a log stream to read its events, oldest first."; refresh icon): select "Log stream" with the full stream names (the first is chosen), table "Time", "Message", "Load more" in the footer, which reads the page after the forward token and appends it; "No newer events." once a page comes back empty. Empty: "No events" / "This log stream has no events yet."
- Table "Recent events (n)" ("What happened to the database in the last 14 days, newest first."; refresh icon): "Time", "Event", "Category". This is Playground's choice for GetRelationalDatabaseEvents: the console's database page shows no event list that was captured.

### Tags and Delete

- Tags: the shared `ResourceTagsTab` (Save changes through `PUT /tags/:resourceName`).
- Delete: the shared `DeleteResourceTab` ("Delete database"; "Deleting the database removes it and its data for good. Create a final snapshot to keep a copy that you can create a new database from.") with the same "Create a final snapshot" choice as the cards. After the delete the page stops reading the database and returns to Databases with the flash.

## Emulator behaviour found while building (release 1.0.553, 2026-11-21)

Adds to `lightsail.md` "Databases"; one correction is marked.

- **The endpoint serves SQL (corrects `lightsail.md`, which says no SQL is served).** A MySQL client logs in on `127.0.0.1:<port>` with the master user and password (`mysql_native_password`, server version "8.4.11"), and `create table`, `insert`, `select` and `show tables` work; a wrong password answers "Access denied for user ...". A PostgreSQL listener answers the SSL request with "S" and a plain startup with a cleartext password request (queries not tried). The endpoint stays reachable with public mode off.
- `masterEndpoint` is absent while the database is creating; the port is assigned at `available` (9300 upwards, one per database, also for copies).
- Generated passwords are 20 characters with punctuation. GetRelationalDatabaseMasterUserPassword `PREVIOUS` (and `PENDING`) answers NotFoundException "The PREVIOUS version of the master user password does not exist" until the password changes once; after a change or a rotation, PREVIOUS is the old one.
- Limits per engine (InvalidInputException, 400): MySQL user names 1 to 16 and passwords 8 to 41; PostgreSQL user names 1 to 63 and passwords 8 to 128; database names up to 64 (MySQL). Names must begin with a letter. Passwords refuse a space, `/`, `"` and `@`. `admin` is accepted as a user name.
- A zone of another Region (`eu-west-1a`) is accepted and the database is placed in that Region; the API refuses it.
- DeleteRelationalDatabase without `skipFinalSnapshot` needs `finalRelationalDatabaseSnapshotName` ("... when skipFinalSnapshot is false, which is its default"); both together are refused. The delete is immediate (the database is gone on the next read) and the final snapshot is `available` about 500 ms later.
- UpdateRelationalDatabase: the backup window must be at least 30 minutes and must not overlap the maintenance window; maintenance days are taken in any case and stored as typed (`wed:04:00-wed:04:30`); `enableBackupRetention` with `disableBackupRetention` is refused; an empty update succeeds. Changes apply at once; one event per change set ("Applied database modification: backupRetentionEnabled" comes as its own event).
- Wrong states (OperationFailureException): stop or reboot needs `available`, start needs `stopped` ("To restart a running database, use RebootRelationalDatabase.").
- Snapshots: taken while stopped or still creating; a snapshot may share a database's name; a copy cannot use a smaller bundle ("... a database restored from a snapshot cannot be created on a smaller bundle"), a High Availability bundle is fine; without a zone the copy lands in a random zone; the copy keeps the master user, database name and current password.
- Events: GetRelationalDatabaseEvents pages by 10 (`nextPageToken` "9"); `durationInMinutes` above 20160 is refused. Categories: creation, configuration change, availability ("Database shutdown", "Database stopped", "Database started", "Database restarted"), backup ("Backing up database: `<snapshot>`", "Finished database backup: `<snapshot>`").
- Logs (stream names as of release 1.0.553; 1.0.1111 lists `error`, `general` and `slowquery` for MySQL): `error/mysql-error-running.log` also records the shutdown, stop, start and restart messages; `general` and `slowquery` answer no events but advance their tokens. PostgreSQL has one stream, `error/postgresql.log`. A forward token past the end answers no events and the same token. An unknown stream is NotFoundException naming the published streams.
- GetRelationalDatabases also pages (`nextPageToken`); the API reads every page.
