# Syncoop

Management of homeowner associations and condominiums: estates, accounting, budgets, fundraisings, assemblies, documents and messages.

- `server`: REST API (Node.js, Express 5, MongoDB)
- `client`: web application (Vue 3, Vuetify 4, Pinia, Vite)

## Requirements

- Node.js 24.22 or later
- MongoDB, for example `docker run -d --name syncoop-mongo -p 27017:27017 mongo:8`

## Quick start (Windows)

```
.\dev.ps1
```

This installs the dependencies if needed, then runs a database, the server and the client together. Open http://localhost:8080 and log in with `admin` / `admin`. Ctrl+C stops everything.

MongoDB doesn't need to be installed. The data and uploaded files are kept in `server/.dev`: delete this folder to start again from scratch. Use `-ApiPort` and `-ClientPort` to change the ports, or `-MongoUri` to use your own database.

The sections below describe the manual setup.

## Server

```
cd server
npm install
npx puppeteer browsers install chrome
cp .env.example .env
npm run dev
```

Set `TOKEN_SECRET` in `.env` before starting, the server refuses to run without it. The Chrome download is only used to generate PDF documents, which also needs the client to be running at `WEBSITE_ROOT`.

The API listens on http://localhost:4000. `npm start` runs it without the automatic restart.

`npm test` runs the API tests on a temporary in-memory MongoDB: your own database is never used. The first run downloads the MongoDB binary.

## Client

```
cd client
npm install
npm run dev
```

The application is served on http://localhost:8080. To change the settings, copy `.env.example` to `.env`.

- `npm run lint` checks the code
- `npm run build` creates the production files in `dist`

## First steps

1. Register a user on the site.
2. In development, emails open as a preview in your browser, with the confirmation link. To really send them, see below.
3. To make this user an administrator, run in `mongosh syncoop`:
   `db.users.updateOne({ username: 'myuser' }, { $addToSet: { roles: 'ROLE_ADMIN' } })`, then log in again.
4. In Administration, create the default accounting numbers and expense categories before adding a condominium. The defaults are for the `fr` region.

## Emails

Sending emails is optional. Set `SMTP_HOST`, and if needed `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD` and `EMAIL_FROM`, in `server/.env`: see `server/.env.example`. The server checks the connection when it starts and logs the result.

Set `WEBSITE_ROOT` to the public address of the site too, as it is used in the links.

`dev.ps1` doesn't read `.env`, so it always uses the browser preview unless `SMTP_HOST` is set in your terminal.
