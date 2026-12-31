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

`playwright-report/index.html` shows what is different when a test fails. `SITE=<folder>` tests another build than `dist`.

### Mutation testing

[Stryker](https://stryker-mutator.io) changes the code in small ways and checks that a test fails each time. A run fails when less
than 80% of the changes are noticed. The code is divided in parts, each with the tests that are about it (`tests/mutation/parts.mjs`):

```
npm run test:mutation -- state          # or calendar, tiles, tools, settings, pages
```

Add `--incremental` to repeat only what changed since the last run. The reports are in `reports/mutation`. Styles and
the layout of the calendar are left out, because the golden tests cover them.

All tests run in GitHub Actions on every pull request and push to `master` (`.github/workflows/ci.yml`), mutation testing weekly and
on demand (`.github/workflows/mutation.yml`).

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
