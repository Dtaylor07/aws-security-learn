# AWS Security Learn

A Node.js and Express security demonstration that integrates Amazon Cognito authentication with a small DynamoDB-backed deposit API.

The application includes:

- Cognito authorization-code login with PKCE and state validation
- ID and access-token verification
- Browser-session authentication and bearer-token authentication
- Cognito group authorization for the admin API
- A public health endpoint and public API
- A DynamoDB deposit demo
- Helmet security headers, JSON body limits, and rate limiting
- Winston JSON logging

## Technology

- Node.js 20 or newer
- Express 5
- Amazon Cognito
- AWS DynamoDB and the AWS SDK for JavaScript v3
- Docker

## Project structure

```text
src/
  app.js                  Express middleware and route registration
  server.js               HTTP server entry point
  config/                 Cognito, DynamoDB, session, and logging configuration
  middleware/             Token verification and group authorization
  routes/                 Auth, public, API, and payment routes
  public/                 Browser demo UI
  Dockerfile              Container build definition
  package.json            Dependencies and npm scripts
```

## Quick start

### 1. Configure AWS Cognito

Create or identify a Cognito user pool and app client. The app client must support authorization code grant and PKCE. Add these callback URLs to the app client's allowed callbacks and sign-out URLs:

```text
http://localhost:3000/auth/callback
http://localhost:3000/
```

Create the `src/.env` file with placeholders such as:

```dotenv
NODE_ENV=development
PORT=3000
HOST=0.0.0.0

AWS_REGION=us-east-1

COGNITO_USER_POOL_ID=us-east-1_example
COGNITO_CLIENT_ID=example_client_id
COGNITO_CLIENT_SECRET=
COGNITO_DOMAIN=https://your-domain.auth.us-east-1.amazoncognito.com
COGNITO_CALLBACK_URL=http://localhost:3000/auth/callback
COGNITO_LOGOUT_URL=http://localhost:3000/
COGNITO_SCOPES=openid email profile

SESSION_SECRET=replace_with_a_random_string_of_at_least_32_characters

DYNAMODB_TABLE=TaylorCloudDeposits
LOG_LEVEL=info
```

`COGNITO_CLIENT_SECRET` is optional for a public app client. If the app client is confidential, provide the matching secret.

### 2. Install and run locally

From the `src` directory:

```powershell
npm install
npm start
```

Development mode with Node's file watcher:

```powershell
npm run dev
```

Open <http://localhost:3000>.

## Environment variables

| Variable | Required | Description |
|---|---|---|
| `NODE_ENV` | No | Defaults to `development`. Production mode is currently rejected because the app does not have a shared session store. |
| `PORT` | No | HTTP port. Defaults to `3000`. |
| `HOST` | No | Listen address. Defaults to `0.0.0.0`. |
| `AWS_REGION` | No | DynamoDB region. Defaults to `us-east-1`. |
| `COGNITO_USER_POOL_ID` | Yes | Cognito user pool ID used to verify ID and access tokens. |
| `COGNITO_CLIENT_ID` | Yes | Cognito app client ID. |
| `COGNITO_CLIENT_SECRET` | No | Required only for a confidential app client. |
| `COGNITO_DOMAIN` | Yes | HTTPS Cognito domain or custom Cognito domain. |
| `COGNITO_CALLBACK_URL` | Yes | Exact allowed authorization callback URL. |
| `COGNITO_LOGOUT_URL` | Yes | Exact allowed sign-out URL. |
| `COGNITO_SCOPES` | No | Whitespace-separated scopes. Defaults to `openid email profile`. |
| `SESSION_SECRET` | Yes | Session signing secret with at least 32 characters. |
| `DYNAMODB_TABLE` | No | DynamoDB table used by payment routes. Without it, those routes return `503`. |
| `LOG_LEVEL` | No | Winston log level. Defaults to `info`. |

Do not commit real secrets or the `src/.env` file. The repository ignores `.env` and `.env.*` files.

## AWS credentials

DynamoDB access uses the default AWS SDK credential provider chain. For local AWS CLI SSO credentials, select the profile for the application process:

```powershell
$env:AWS_PROFILE = "your-sso-profile"
$env:AWS_REGION = "us-east-1"
```

An ECS task, EC2 instance, or container in AWS should use an IAM role instead of an access key. The role needs only the DynamoDB actions required by the configured table.

## DynamoDB setup

The default table name in the demo environment is `TaylorCloudDeposits`. The table must use `depositRequestId` as the partition key.

Example table fields:

```text
depositRequestId  String partition key
accountNumber     String, 8 to 16 digits
phoneNumber       String in E.164 format
amount            Number greater than zero and at most 100000
status            String
createdAt         ISO 8601 timestamp
```

For a minimal demonstration table:

```powershell
aws dynamodb create-table `
  --table-name TaylorCloudDeposits `
  --attribute-definitions AttributeName=depositRequestId,AttributeType=S `
  --key-schema AttributeName=depositRequestId,KeyType=HASH `
  --billing-mode PAY_PER_REQUEST `
  --region us-east-1
```

## Routes

| Method | Path | Authentication |
|---|---|---|
| `GET` | `/` | Serves the browser demo |
| `GET` | `/health` | Public health check |
| `GET` | `/api/public` | Public |
| `GET` | `/auth/login` | Starts Cognito login |
| `GET` | `/auth/callback` | Cognito OAuth callback |
| `GET` | `/auth/logout` | Destroys the local session and starts Cognito logout |
| `GET` | `/api/profile` | Cognito access token or authenticated browser session |
| `GET` | `/api/admin` | Authenticated user in the Cognito `Admins` group |
| `POST` | `/payment` | Demo route; intentionally unprotected |
| `GET` | `/payment/:depositRequestId` | Demo route; intentionally unprotected |
| `GET` | `/payments/:accountNumber` | Demo route; intentionally unprotected |

### Authentication examples

After browser sign-in:

```powershell
curl.exe http://localhost:3000/api/profile
```

With a Cognito access token:

```powershell
curl.exe -H "Authorization: Bearer <access-token>" http://localhost:3000/api/profile
```

Example deposit request:

```powershell
$body = @{
  accountNumber = "12345678"
  phoneNumber = "+15551234567"
  amount = 25.50
} | ConvertTo-Json

curl.exe -Method POST `
  -Uri http://localhost:3000/payment `
  -ContentType "application/json" `
  -Body $body
```

## Docker

The container runs `src/server.js` on Node 22, listening on port `3000`.

Build from the repository root:

```powershell
docker build -f src/Dockerfile -t aws-security-learn ./src
```

Run with the environment file:

```powershell
docker run --rm `
  --env-file src/.env `
  -p 3000:3000 `
  aws-security-learn
```

To pass local AWS credentials to the container, add AWS credential environment variables or mount your AWS configuration. Prefer an IAM role for deployed workloads.

## Security notes

This repository is an AWS security learning application. Several areas are intentionally basic:

- The in-memory Express session store is for local development only.
- Setting `NODE_ENV=production` is intentionally rejected until a shared session store is configured.
- `/payment`, `/payment/:depositRequestId`, and `/payments/:accountNumber` are intentionally unprotected demo endpoints.
- The account lookup route performs a DynamoDB scan and is suitable only for a small learning table.
- Cognito callback, logout, and session settings must exactly match your configured app client and domain.

Do not expose the demo payment routes or deploy this configuration without adding authentication, authorization, input-validation policy, audit logging, encryption controls, and a production session store.