# Device Loan: Web App

The **Web App** of the Campus Device Loan Program (Cloud Native DevOps assignment): a single-page app
for browsing devices, reserving one, and, for staff, handing devices over and taking them back. It calls
the [Catalogue Service](https://github.com/cstriker421/device-loan-catalogue) and the
[Loan Service](https://github.com/cstriker421/device-loan-loans).

## At a Glance

| | |
|---|---|
| C4 container | Web App (SPA) |
| Technology | React 18, TypeScript, Vite, Auth0 SPA SDK (sign-in with PKCE) |
| Hosting | Azure Storage static website, deployed by GitHub Actions |
| Tests | Vitest and Testing Library, run with `npm test` and in CI |

## What each user can do

| User | Can |
|---|---|
| Anyone | Browse devices (brand, model, category) |
| Student | Sign in, see how many of each device are free, reserve one (the due date is shown), see their loans |
| Staff | Sign in, see every reserved or loaned device, hand a device over, take it back |

The app reads roles from the access token only to choose what to show. Every rule is enforced by the services,
which answer `401` or `403` whatever the page shows.

## Configuration

Settings are read at start-up from `/config.json`, so the same build can be promoted between
environments; the pipeline writes the file for each one. None of these values is a secret.

| Key | Meaning |
|---|---|
| `catalogueApiUrl` | Catalogue Service root URL |
| `loanApiUrl` | Loan Service root URL |
| `auth0Domain` | Auth0 tenant host |
| `auth0ClientId` | The Auth0 single-page application's client ID |
| `auth0Audience` | The API identifier, `https://deviceloan.api` |

Tokens stay in memory and are never written to local storage. Every request carries a new
`x-correlation-id` header so one action can be followed through both services' logs.

## Run it locally

```bash
npm ci
cp public/config.example.json public/config.json   # git-ignored
npm run dev                                        # http://localhost:5173
npm test
```

`http://localhost:5173` must be in the Auth0 application's allowed URLs and in both services' CORS settings.

## Deployment

`.github/workflows/build.yml` runs the tests with coverage and builds once on every push and pull request.
On a push to `main` it signs in to Azure with GitHub OIDC (no stored password), writes the Test
`config.json`, uploads the site to the storage account's `$web` container, and checks that the page and its
settings are served.
