# Syncoop

Management of French condominiums, property companies (SCI) and rentals in one's own name, with the French rules built in.

- **Condominiums**: accounting and its five statements, budgets, calls for funds, works fund and plan, assemblies with votes in the room, by correspondence or by a representative, sales of estates, national register
- **SCI**, with income tax (IR) or corporate tax (IS): leases, rents, receipts, revisions, associates, figures of the declarations 2072, 2065 and 2033, VAT
- **Rentals in one's own name**, furnished (LMNP, LMP) or not: the same leases and accounts, flat rate and real expenses compared, depreciation and its limit, deficits, figures of the declarations 2031, 2033 and 2044
- **Sales of properties**, for an SCI with income tax or an owner: estimate of the taxes on the capital gain
- **Tourist rentals**, for an SCI or an owner: income by platform, commissions, nights, tourist tax, VAT of the hotel services and of the foreign platforms. Only the management and the accounts: no bookings, no contact with the guests
- **All of them**: bank statements and direct debits, reading of the invoices, late payments with interest, letters with proof, electronic invoices, incidents, meters, calendar, documents, messages, AI assistants

The external services are all optional.


- `server`: REST API (Node.js, Express 5, MongoDB)
- `client`: web application (Vue 3, Vuetify 4, Pinia, Vite)

## Requirements

- Node.js 24.22 or later
- MongoDB 8 running as a replica set, even with a single server: the accounts need its transactions, and the server refuses to start without it. For example:

```
docker run -d --name syncoop-mongo -p 27017:27017 mongo:8 --replSet rs0
docker exec syncoop-mongo mongosh --eval "rs.initiate({ _id: 'rs0', members: [{ _id: 0, host: 'localhost:27017' }] })"
```

## Hosting

Everything runs on one Linux machine with Docker: the database, the server, and the website with its HTTPS certificate.

1. Make the DNS record of your address lead to the machine, and open the ports 80 and 443.
2. `cp .env.example .env`, then set at least `SITE_ADDRESS`, `ACME_EMAIL`, `TOKEN_SECRET` and the `SMTP_*` settings. The address in the example is a placeholder.
3. `docker compose up -d --build`
4. Register on the website, then become administrator: `docker compose exec server node scripts/admin.js <username>`
5. Sign in again, and create the default accounting numbers and expense categories in Administration.

To update: get the new version, then run `docker compose up -d --build` again.

**Monitoring**: `https://<address>/api/health` answers 200 when the database, the scheduled tasks and the backups are fine. Give it to a monitoring service.

**Backups**: every day, in the `backups` volume or in `BACKUP_PATH`. A backup on the same machine is not enough: copy the folder somewhere else every day. To restore on a new installation, before its first user:

```
docker compose up -d database
docker compose run --rm -v /path/of/the/backup:/restore:ro server node scripts/restore.js /restore
docker compose up -d --build
```

`scripts/check-hosting.sh` tries the whole installation, a backup and its restore, in separate containers which it removes.

**Bank accounts**: the statements are imported from files (CAMT.053, OFX, CFONB 120, CSV). To read them automatically, create an application on [Enable Banking](https://enablebanking.com), with `https://<address>/bank/callback` as redirect address, then set `BANK_SYNC_APPLICATION` and `BANK_SYNC_KEY`. Check its price and its contract first. Each manager gives their agreement to their bank, for up to 180 days.

**Letters**: every letter is followed with its dates and proofs. There are three ways to send one:

- By hand: the user prints it, then writes down the dates and adds the receipt.
- With a provider ([AR24](https://www.ar24.fr), [MySendingBox](https://www.mysendingbox.fr) or [Maileva](https://www.maileva.com)): each organisation enters its own account in its settings and pays the provider directly. The accounts are encrypted with `SECRETS_KEY`. A provider is one file in `server/services/mail`, see `providers.js` for what it has to give.
- By digital delivery with proof, made by this server when the emails are configured. `DELIVERY=false` removes it. The proofs are sealed (PDF signature), with a certificate made by the server unless `SEAL_KEY` and `SEAL_CERTIFICATE` give another one, and a time stamp when `SEAL_TIMESTAMP_URL` is set. `GET /delivery/certificates` gives the certificates, to check a seal.

> The digital delivery is **not** a "lettre recommandée électronique". In France this name, or any name which could be confused with it, is only for the providers qualified by the ANSSI, with a fine of up to 375 000 € for a company (articles L. 100 and L. 101 of the code des postes et des communications électroniques). Keep the notices of the application.

**Payment of the charges**: each co-owner or tenant has a page with the amount due, the IBAN and the reference of the bank transfer. The payment by card is off by default, as the fees of the providers cannot be charged to the payer. With `CHARGE_PAYMENTS=true`, each condominium or SCI can connect its own [Stripe](https://stripe.com), [Mollie](https://www.mollie.com) or [PayPal](https://www.paypal.com) account, and the money goes directly to it.

**Paid plans**: off by default, everything is free. There are two of them, see `.env.example` for all their settings:

| | Premium (`PLAN_PRICE`) | Pro (`PLAN_PRO_PRICE`, optional) |
|---|---|---|
| Ordered by | A condominium or an SCI, on its page "Plan" | The owner of an organisation, for everything it manages |
| Price | Fixed part + `PLAN_PRICE_PERSON` for each co-owner (or associate and tenant) | The same, + `PLAN_PRO_PRICE_ENTITY` for each condominium or SCI |
| Adds | Reading of the bank, registered letters | The same, for all of them. The letters are shared |
| Invoice | In the documents and the books of the customer | On the page of the plan: an organisation has no books |

The registered letters are sent on paper with **your** account ([MySendingBox](https://www.mysendingbox.fr) or [Maileva](https://www.maileva.com), `PLAN_MAIL_PROVIDER`), and you pay them. Check first that its contract allows you to send for your customers. Each plan includes `PLAN_LETTERS_PERSON` letters for each person (1.5 by default), and `PLAN_LETTER_PRICE` sells more of them. A letter over `PLAN_LETTER_PAGES` pages counts for several ones. Nothing is sent beyond what is paid, a letter which fails before it leaves is given back, and "Administration" compares what the letters of each order cost you. The server refuses to start with included letters but no price for each person: a large condominium would make you lose money.

A plan is paid with a bank transfer (`PLAN_IBAN`), that an administrator confirms in "Administration", or with a provider (`PLAN_STRIPE_KEY`, `PLAN_MOLLIE_KEY` or `PLAN_PAYPAL_CLIENT`). Nothing is renewed by itself. Without a plan, nothing else is limited.

The server asks the providers for the result of a payment: there is no webhook to configure, but `WEBSITE_ROOT` has to be the public address. A provider is one file in `server/services/payment`.

> The invoices of the plan are PDF files. A French company also has to send them through a registered platform once it is concerned (September 2027 for the small ones).

**Electronic invoices**: optional. Each condominium or SCI connects its own account of a French registered platform, [SUPER PDP](https://www.superpdp.tech) or [B2Brouter](https://www.b2brouter.net), in its page "Electronic invoices". The server asks it every hour. Without one, the file of an invoice (CII, EN 16931) can be downloaded. A platform is one file in `server/services/einvoice`.

**Reading of the invoices**: a manager gives the PDF or the photo of an invoice, and the expense (or the operation of an SCI) is filled in. They check it before anything is saved. The file stays attached, only for the managers, and an invoice which looks like a known one is reported.

- By default (`INVOICE_READER=local`) it is free, for everybody, and nothing leaves the server: the electronic data of the invoice first (Factur-X, CII or UBL inside the PDF), then the text of the PDF, then the recognition of the characters of a photo or a scan. The French data of the recognition is installed with the server. A photo takes a few seconds of a processor, one at a time.
- `INVOICE_READER=claude` with `INVOICE_READER_KEY` sends the document to the AI service of Anthropic instead. You pay each document: `INVOICE_READER_LIMIT` and `INVOICE_READER_TOTAL` limit them each month, and `INVOICE_READER_PLAN=true` keeps it for the paid plans. The manager is told where the document goes and can refuse. The electronic data is still read here, and the local reader takes over when the service fails.
- Another service is one file in `server/services/invoice`, added to `readers.js`.

> Before using an external service, check your contract with it, and add it to your processors (`VITE_LEGAL_STORAGE`): it can process the documents outside the European Union.

**Register of the condominiums**: the properties of a French condominium show what the national register says, from the open data. `REGISTER_SEARCH=false` removes this search. The figures of the yearly update are prepared here, to be copied on the site of the register. A syndic can also send them directly, with their number of declarant and a certificate:

1. Buy a client certificate "for a server" (RGS or eIDAS) from a certification authority. There is one for each declarant, for all its condominiums. A professional needs their SIREN in it.
2. Add the certificate, without its private key, on the [site of the register](https://www.registre-coproprietes.gouv.fr/aide/documentation-web-services): "Mon établissement", then the parameters of the web services.
3. In the properties of a condominium, open "Direct declaration" and paste the certificate with its private key. They are encrypted with `SECRETS_KEY`, and used for all the condominiums of the organisation.

To try it without certificate, ask the register for a code of its test environment.

**AI assistants**: off by default. With `MCP=true`, a user can connect an assistant which supports the [Model Context Protocol](https://modelcontextprotocol.io) with the address `https://<address>/mcp`, and see or remove it in "Security". The website needs HTTPS.

- The assistant signs in with OAuth 2.1, made by this server (`server/services/OAuthService.js`): the user accepts on a page of the website, and chooses if it can also add data. Its tokens are not valid for the API. They end when the user changes their password.
- It has the rights of the user, at most. The tools are in `server/services/assistant/tools.js`. They read, add a task or an expense, and prepare operations as drafts. None deletes, pays, votes or sends.
- The email, phone number, postal address and IBAN fields are removed from the answers. The names and the amounts are not, nor what somebody wrote in a label or a note: they go to the provider of the assistant.

> None of these connections was tried with a real account: test each one with a test account first.

## Daily management

The same pages and services are used by a condominium and an SCI: late payments, incidents and works, suppliers and contracts, maintenance log, works plan, meters, calendar, polls and letters. See `server/routes/condominium/management.js` and `client/src/views/management`.

- **Reminders are never sent alone**: the application proposes the next step, and a manager starts it. A formal notice is a document, sent afterwards as a registered letter.
- **Interest and recovery costs** are never added alone either: after a formal notice, a manager checks the calculation, then adds them to what the person owes. The legal rate changes twice a year: a daily job reads the next one on service-public.fr (`LEGAL_RATES_SEARCH`), then an administrator confirms it in "Administration", or enters it. Until then, the managers can use it with the mark "not confirmed". If none was found, they are asked for it.
- The **works plan** shows the planned works of the next ten years. It follows the votes of the assemblies, creates the budget of the voted works, and compares the payments to the works fund with the smallest ones of the law.
- The readings of the meters become a share key, with a fixed part for the heating (30 % by default).
- A co-owner or an associate can report a problem and answer the polls. The managers choose what the others see.
- The documents can be PDF files, photos, and Word, Excel or LibreOffice files without macros. Only the content of the file decides what it is.
- On a phone, the website can be installed like an application. It only keeps a page saying that the network is missing: no data stays on the device.

## Automatic checks

`.github/workflows/checks.yml` runs the server tests, the lint, the texts, the build, a browser test and the hosting check. It is off by default: create the variable `RUN_CHECKS` with the value `true` in the settings of the repository (Actions > Variables) to run them at each push. They can always be started by hand. GitHub Actions reads it, and so do Gitea and Forgejo Actions when they are enabled with a runner. The hosting check needs a runner with Docker.

## Quick start (Windows)

```
.\dev.ps1
```

This installs the dependencies if needed, then runs a database, the server and the client together. Open http://localhost:8080 and log in with `admin` / `admin`. Ctrl+C stops everything.

MongoDB doesn't need to be installed. The data and uploaded files are kept in `server/.dev`: delete this folder to start again from scratch. Use `-ApiPort` and `-ClientPort` to change the ports, or `-MongoUri` to use your own database, which must be a replica set too.

`.\dev.ps1 -Demo` also adds an example to a database without condominium: a condominium whose last year is closed, with an assembly to prepare, and an SCI which declares the VAT, and rentals in one's own name, furnished and unfurnished. Its co-owners are `alice`, `bruno` and `chloe`, with the password `demo`. With your own database, run `npm run seed -- --demo` in `server` instead. It refuses to run with `NODE_ENV=production`.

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

`npm test` runs the API tests on temporary databases, in several processes: your own database is never used. The first run downloads the MongoDB binary. `npm test -- bank sci` only runs the files with these names.

`npm run test:browser` uses the built application in a real browser, with its own database. Give it a folder to keep the screenshots and the documents: `npm run test:browser -- D:\screens`. Add `condominium`, `company` or `example` after it to only run this part.

## Backups

```
npm run backup -- D:\backups
npm run restore -- D:\backups\syncoop-20260101-030000
```

The backup saves the database and the uploaded files in a new folder, while the server is running. It uses `MONGODB_URI` and `UPLOAD_DIRECTORY`. The server does it every day when `BACKUP_DIRECTORY` is set, and then removes the old ones: it keeps the latest one of each of the last 7 days, 5 weeks and 12 months (`BACKUP_DAYS`, `BACKUP_WEEKS`, `BACKUP_MONTHS`). Copy the folders to another place, and try a restore from time to time.

The restore checks each file, and only writes in an empty database and an empty upload folder: stop the server and set `MONGODB_URI` and `UPLOAD_DIRECTORY` to new ones.

## Personal data

A user can download their data and delete their account by themselves. Every day, the server also removes old notifications, accounts never confirmed, and the email and phone of former tenants: see `RETENTION_*` in `server/.env.example`.

`docs` has the points to check with a lawyer and an accountant, in French. The terms of use, the privacy policy and the data processing agreement show a warning until `VITE_LEGAL_REVIEWED=true` is set for the client. The legal notice page lists the `VITE_LEGAL_*` settings which are still missing.

When the terms or the agreement change, change their version in both `server/config.js` and `client/src/plugins/legal.js`: everybody is asked to accept again.

## Client

```
cd client
npm install
npm run dev
```

The application is served on http://localhost:8080. To change the settings, copy `.env.example` to `.env`.

- `npm run lint` checks the code
- `npm run texts` checks that every text exists in every language
- `npm run build` creates the production files in `dist`

## First steps

1. Register a user on the site.
2. In development, emails open as a preview in your browser, with the confirmation link. To really send them, see below.
3. To make this user an administrator, run `npm run admin -- myuser` in `server`, then log in again.
4. In Administration, create the default accounting numbers and expense categories before adding a condominium. The defaults are for the `fr` region.

## Emails

Sending emails is optional. Set `SMTP_HOST`, and if needed `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD` and `EMAIL_FROM`, in `server/.env`: see `server/.env.example`. The server checks the connection when it starts and logs the result.

Set `WEBSITE_ROOT` to the public address of the site too, as it is used in the links.

`dev.ps1` doesn't read `.env`, so it always uses the browser preview unless `SMTP_HOST` is set in your terminal.
