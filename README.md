# Booking Calendar App
React based client side of booking calendar app.

## How to run?
```
npm ci

npm start                   # with the backend running on this computer, on port 5077
npm run start:dev-api       # with the backend of the dev environment, without police and ISTAT
```

The app opens on http://localhost:3000.

## Configuration

The build is the same for every environment. Before the app starts, the page loads `/config.js`, which has to be next to `index.html`
and holds what is different in each environment:

```js
window.config = { apiUrl: "https://api.example.com/api/v1" };
```

The commands above provide it by themselves.

### New versions

A build carries its commit, taken from the variable `COMMIT`, in the bundle and in a `<meta name="version">` tag of `index.html`.
An open page reads the live `index.html` every minute while it is visible, and when somebody comes back to it. When the two commits
differ, it offers to load the page again. It never does that by itself, and asks first when there are changes that were not saved.

## Testing

Node is needed in the version written in `.nvmrc`, and Docker for the golden tests.

```
npm ci
npm test                    # unit and integration tests
npm run test:unit
npm run test:integration
```

- **Unit tests** (`tests/unit`): the state of the app, the requests to the API and the date functions.
- **Integration tests** (`tests/integration`): the whole app with its real store, in a simulated browser (jsdom).

No test contacts a real service. The backend is replaced with `tests/fake-api`, which keeps its state during a test, checks the
tokens and answers with the shapes and status codes of the real one. Guests and bookings in it are made up.

### Golden tests

Playwright opens the built app in Chromium, in the main states of every page, and compares it with the screenshots in
`tests/golden/screenshots`. Dragging bookings is tested here too, because it needs a real layout and a real mouse.

```
npm run build
npm run test:golden
```

The browser always runs in the Docker image of Playwright, because fonts and pixels differ between computers. To accept a change of
the appearance, take the screenshots again and review the difference in git:

```
npm run test:golden -- --update-snapshots
```

`playwright-report/index.html` shows what is different when a test fails. `SITE=<folder>` tests another build than `dist`: in GitHub
Actions it is the package that will be deployed.

### Mutation testing

[Stryker](https://stryker-mutator.io) changes the code in small ways and checks that a test fails each time. A run fails when less
than 80% of the changes are noticed. The code is divided in parts, each with the tests that are about it (`tests/mutation/parts.mjs`):

```
npm run test:mutation -- state          # or calendar, tiles, tools, settings, pages
```

Add `--incremental` to repeat only what changed since the last run. The reports are in `reports/mutation`. Styles and
the layout of the calendar are left out, because the golden tests cover them.

## Delivery

There is one long-lived branch, `master`. Work on short-lived branches and merge them with a pull request, once its checks pass.

| Event | What happens |
| --- | --- |
| pull request | unit and integration tests, golden tests on the package, Terraform checks, Trivy (`ci.yml`) |
| merge to `master` | the same, then the tested package is published and deployed to dev (`deploy.yml`) |
| tag `v*` | the package of that commit is deployed to prod, without building it again (`release.yml`) |
| by hand | the live version is switched to another one that was deployed before (`switch.yml`) |
| every Monday | mutation testing (`mutation.yml`), Trivy on `master` and on the latest release (`trivy.yml`) |

There is one package per commit, `site.tar.gz` with its SHA-256. The golden tests run on it, and the same file goes to dev and to
prod: the summary of each deploy shows its SHA-256. What is different in each environment is only in `config.js`, which the deploy
writes.

To release a version, set it in `package.json` and add its changes to the changelog below, merge that, then tag the commit of
`master`:

```
git tag v1.7.0
git push origin v1.7.0
```

### Versions and rollback

Each environment has a bucket that keeps every version it ever got:

```
versions/<commit>/...   the files of one version, never changed or deleted
config.js               settings of the environment, shared by all versions
index.html              copy of the index.html of the live version
dist/bundle.js          copy of public/reload.js, for browsers that kept pages of the app before v1.7.0
```

Replacing the `index.html` in the root is what makes a version live. A deploy does that last, then checks that every file is served
as it is in the package. If not, it puts the previous version back and fails.

To go back by hand, start the *Switch version* workflow in the Actions tab:

- **prod**: choose the tag of the version instead of `master`, and leave the commit empty;
- **dev**: keep `master`, and write the whole commit SHA of the version.

It takes about a minute, and the next deploy moves forward again. Pages that are open offer to load the other version.

Only the files of the app change that way. `config.js` and the Terraform code stay as they are, so changes to them must also work
with older versions: add first, and remove in a later version.

The infrastructure is in `terraform` ([documentation](terraform/README.md)).

The repository is public, and so are the logs of the workflows. They hide the accounts, the buckets and the output of Terraform,
which is kept in a private bucket. Do not print any of that in a new step.

## What is it?
A client side part of a web app for managing hotel bookings by organazing them in a calendar view. Intended for hotel administrators' usage.

## What can it do?
- Display bookings in a calendar.
- DnD for assign a booking to a room, or unassign it.
- Colorize bookings.
- Show warnings whether a booking was assigned to a wrong room.
- Display bookings and guests detailed info.
- Bookings/guests search.
- Statistics gathering (Italy related).

## Dependencies?
- **React**: the base of the app.
- **Redux**: global data managing.
- **Material UI**: styling.
- **React Router**: single page app routing.

## Changes

### v1.7.0
- New address of the API and new hosting.
- A message tells when another version is available, also after a rollback. It asks first when unsaved changes or typed text would be lost.
- Opening the address of a booking no longer leaves an empty page.
- A booking no longer disappears from view when it returns to an unassigned area that was empty.
- A booking that returns to the unassigned area gets its row back, instead of one below all the others of the same day.
- Unsaved changes of rooms and colours stay when the bookings are loaded again. A message names the bookings whose changes do not fit any more.
- A room that is saved while the bookings are loading no longer goes back to the old one for some minutes.
- Requests no longer wait forever when the login has expired, and those that waited for a new login show their errors.
- Empty or different passwords are no longer sent, and the visible name can no longer be erased by accident.
- Names with more spaces than needed, or with a single word, no longer break the calendar and the list of bookings.
- Labels of the ISTAT dialogs belong to the right fields.
- Screen readers know the names of all buttons, and read messages and the list of places while a dialog is open.
- Bookings can be moved on touch screens: hold one for a moment, then drag it. The calendar scrolls near the top and the bottom.
- No text is selected while a booking is dragged, and a quick drag also works after scrolling to the side.
- Pressed entries of the menu and of the list of bookings no longer flash red, and the disabled button and the selected menu entry have readable text.
- Current versions of React, Redux Toolkit, Material UI and the other libraries. Some colours and the font are slightly different.
- The colours of the app follow the one of the structure, which is chosen in the settings. The background is slightly darker.
- Automated tests, a delivery pipeline and Terraform.

### v1.6.3
- Polling of bookings only if window is focused.

### v1.6.2
- Added panoramic view allowing to schematically visualize occupations.
- Fixed remaining app bar scroll state on page change.
- Fixed base64 issues with binary content type responses from AWS.

### v1.6.1
- Pointing to backend API hosted on Amazon.

### v1.6.0
- Migrated API calls to RTK Query.
- Handling authorization to backend.
- Moved settings page from app drawer into a dedicated page with tabs for user and structure data.
- Static italian localization for date formats.

### v1.5.4
- Considering wether deposit is with bank transfer for displaying payment notification.

### v1.5.3
- Added deposit not confirmd sign to tiles.

### v1.5.2
- Animated exit from ISTAT screen on data sent.
- Fixed surface dim not restored when exiting from ISTAT not by navigation back button.

### v1.5.1
- Overhaul of ISTAT export. Data can be edited before exporting.
- Better error handling from backend.
- Added possibility to dim surface.

### v1.5.0
- Introduced selector of columns in table.
- Selecting date in date picker in table moves first column to selected date.

### v1.4.2
- Fixed canadian locale date strings breaking date string formatting.

### v1.4.1
- Added error detailed description in snackbar.

### v1.4.0
- Added circular progress while tiles are still loading.
- Better optimization on tiles dragging.
- Added vertical scrolling in calendar.
- Custom scrollbars.
- Fixed various minor errors.
- Added base board information to tiles.

### v1.3.0
- Fixed bookings page issue on trying to use booking color directly from back end, which might be unsigned.
- Better DnD. Using mouse events instead of HTML5 DnD API. Can drag and scroll.

### v1.2.1
- Prepared configs for production.
- Fixed bug when trying to parse json from POST requests which do not have response body.

### v1.2.0
- Getting along with web service API. Slightly changed endpoints, data structures etc.
- Handling html entities which may occur in fields from back-end response.
- Splitting clients query by periods of time to improve responsiveness of the search.
- Considering police and istat data publications directly to their web services, without downloading intermediate files.
- Download police ricevuta directly from their web service.

### v1.1.2
- Allow only booking name in bookings fetch request.

### v1.1.1
- Merged floors and rooms GET API method endpoints.

### v1.1.0
- Added hotel edit page.
- Splitted hotel API endpoint into two: floors and rooms.
- Using material color utilities for colors generation.
- Fixed booking details show alerts when it should not show them.
- Room id is referenced from tile data, instead of just room number.

### v1.0.1
- Better API endpoints.
