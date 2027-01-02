# <img src="client/src/assets/img/logo_icon.png" height="36" align="center" alt=""> Syncoop

[![Build on main](https://github.com/syncoop/syncoop/actions/workflows/checks.yml/badge.svg?branch=main&event=push)](https://github.com/syncoop/syncoop/actions/workflows/checks.yml?query=branch%3Amain)

Syncoop is open-source property management software for France. Individuals and families manage their own rentals, companies and condominiums. Professional teams choose the activities and portfolios they manage. Self-hosting is free. Hosted plans and third-party services can have separate costs.

Explore the [five French walkthroughs](https://syncoop.org/fr/) or enable the [read-only demos](docs/pages-publiques.md) on your instance. They use fictional data and require no account.

- **Agencies** combine sales, letting, rental management and condominium management. Assign portfolios, publish selected properties on an optional branded website, receive enquiries, organise viewings and follow owner statements. The [agency guide](docs/agence.md) covers the inbox, website domains, client portal, integrations and the limits of the management ledger.
- **Independent agents** track prospects, property matches, viewings, offers and commissions. A network can restrict access to assigned records and dates. See the [agent guide](docs/mandataire.md).
- **Condominiums**: accounting and its five statements, budgets, calls for funds, works fund and plan, assemblies with votes in the room, by correspondence or by a representative, sales of estates (figures before the promise, statement for the notary, opposition to the price), national register
- **SCI**, with income tax (IR) or corporate tax (IS): leases, rents, receipts, revisions, associates, figures of the declarations 2072, 2065 and 2033, VAT
- **Rentals in one's own name**, furnished (LMNP, LMP) or not: the same leases and accounts, flat rate and real expenses compared, depreciation and its limit, deficits, figures of the declarations 2031, 2033 and 2044
- **Sales of properties**, for an SCI with income tax or an owner: estimate of the taxes on the capital gain, with the common exemptions of each owner, such as the main home
- **Tourist rentals**, for an SCI or an owner: income by platform, commissions, nights, tourist tax, VAT of the hotel services and of the foreign platforms. Only the management and the accounts: no bookings, no contact with the guests
- **All of them**: bank statements and direct debits, reading of the invoices, late payments with interest, letters with proof, electronic invoices, incidents, meters, calendar, documents, messages, AI assistants

The external services are all optional.

### Professional workflows and optional modules

A professional organisation can run without a website or an external listing feed. Enabling one does not publish to the other. Rental applications and public booking links belong to rentals. Sales have a separate publication lifecycle tied to the mandate.

The website inbox accepts enquiries and can reply by email. Configure SMTP for delivery. The optional inbound email module connects a trusted gateway. A single-use reply link works without that gateway. Property conversations and client portal exchanges retain their own access rules. Enable local CAPTCHA or Google reCAPTCHA v2 at instance level if needed.

CRM, social publishing, listing feeds, RESO, DossierFacile and AI providers depend on configured modules and partner access. See the [integration notes](docs/agence.md) before connecting production accounts. MCP tools use the caller’s permissions. The assistant can read a conversation, while a person confirms and sends replies in Syncoop.

### Personal organisations

By default, the personal dashboard offers a personal space when creating a condominium, SCI or direct rental. Registration and opening a form create nothing. On the first submission, after acceptance of the data processing agreement, Syncoop creates one organisation under the user's name. It uses the profile address when available, otherwise the first address provided. Later submissions reuse that space, including after a failed setup. Managers and accountants invited to the space get their usual access to its entities.

Users can choose another organisation they own. Starting from an organisation always keeps that destination. Existing organisations are never automatically renamed, merged or reclassified. A unique database index limits each owner to one personal organisation, even across simultaneous requests.

Set `PERSONAL_ORGANIZATION=false` in the deployment or server environment to restore the previous creation flow. Existing spaces and their contents remain accessible.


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

Docker runs MongoDB, the backend and the frontend. Choose one HTTPS configuration. Both use the same public domain and API routes.

**Host reverse proxy (default)**

Only the frontend publishes a port, on 127.0.0.1. Nginx on the host handles TLS. Add this location to the HTTPS server block for your domain and redirect public HTTP requests to HTTPS. If you change `HTTP_PORT`, update `proxy_pass` to match.

```nginx
location / {
    proxy_pass http://127.0.0.1:8080;
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $remote_addr;
    proxy_set_header X-Forwarded-Proto $scheme;
    proxy_buffering off;
}
```

**Caddy-managed HTTPS**

With Docker Compose 2.24.4 or newer, set the following in .env on Linux, using your own email address. On Windows, separate the file names with a semicolon.

```dotenv
COMPOSE_FILE=compose.yaml:compose.caddy.yaml
ACME_EMAIL=admin@example.com
```

Free ports 80 and 443 on the host. Caddy publishes both ports, redirects HTTP to HTTPS and stores certificates in the certificates volume. Port 8080 stays internal for PDF generation. To switch back, remove COMPOSE_FILE and run `docker compose up -d --build` before starting the host proxy.

**Container permissions**

All three services start without root, drop all Linux capabilities and disable privilege escalation. MongoDB runs as UID 999, Node as UID 1000 and Caddy as UID 10001. Docker initializes new named volumes with the image permissions. For bind mounts, grant the corresponding user write access to its data directories. Caddy listens on 8081 and 8443 inside the container for public HTTP and HTTPS.

If upgrading an existing Caddy installation with root-owned certificates, back up the certificate volume and stop the stack first. With Caddy mode enabled, run this one-time ownership repair from the project directory before starting the new version. It uses a temporary container with root access to the certificate volume.

```sh
docker compose stop
docker compose build web
docker compose run --rm --no-deps --user 0:0 --cap-add CHOWN --cap-add DAC_OVERRIDE --entrypoint chown web -R 10001:10001 /data
```

**Installation for either mode**

1. Make the DNS record of your address lead to the machine, and open the ports 80 and 443.
2. `cp .env.example .env`, apply your HTTPS settings above, then set at least `SITE_ADDRESS`, `TOKEN_SECRET`, `SECRETS_KEY` and the `SMTP_*` settings. The address in the example is a placeholder.
3. `docker compose up -d --build`
4. Register on the website, then become administrator: `docker compose exec server node scripts/admin.js <username>`
5. Sign in again, and create the default accounting numbers and expense categories in Administration.

To update: get the new version, then run `docker compose up -d --build` again. When the format of the database changed, the server first makes a backup, then changes it before it starts (see "Releases"). If that fails, it does not start and its logs say why: nothing is half changed.

**Monitoring**: `https://<address>/api/health` answers 200 when the database, the scheduled tasks and the backups are fine. Give it to a monitoring service. A task which fails is `failed` there until it works again. An unexpected error shows a reference to the user: search it in the logs.

One server is the supported setup. With several ones, the scheduled tasks still run once at a time, but the limits of attempts are counted by each server.

**Uploaded files** are stored in the `uploads` volume by default. To use a host folder, set `UPLOAD_PATH=/srv/syncoop-uploads` in `.env`. Choose a folder separate from the backups and grant write access to UID 1000. On an existing installation, stop the server and copy the current uploads into the new folder before switching paths. Docker does not migrate the files automatically.

**Backups**: every day, in the `backups` volume or in `BACKUP_PATH`. A backup on the same machine is not enough: copy the folder somewhere else every day. To restore on a new installation, before its first user:

```
docker compose up -d database
docker compose run --rm -v /path/of/the/backup:/restore:ro server node scripts/restore.js /restore
docker compose up -d --build
```

`scripts/check-hosting.sh` tries the whole installation, a backup and its restore, in separate containers which it removes.

**Bank accounts**: the statements are imported from files (CAMT.053, OFX, CFONB 120, CSV, or PDF when its lines match its balances). To read them automatically, create an application on [Enable Banking](https://enablebanking.com), with `https://<address>/bank/callback` as redirect address, then set `BANK_SYNC_APPLICATION` and `BANK_SYNC_KEY`. Check its price and its contract first. Each manager gives their agreement to their bank, for up to 180 days. The customers of [Qonto](https://qonto.com/fr) need none of this: they fill in the key of their own account in the page "Bank", the same one as for the electronic invoices.

**Letters**: every letter is followed with its dates and proofs. There are three ways to send one:

- By hand: the user prints it, then writes down the dates and adds the receipt.
- With a provider ([AR24](https://www.ar24.fr), [MySendingBox](https://www.mysendingbox.fr) or [Maileva](https://www.maileva.com)): each organisation enters its own account in its settings and pays the provider directly. The accounts are encrypted with `SECRETS_KEY`.
- By digital delivery with proof, made by this server when the emails are configured. `DELIVERY=false` removes it. The proofs are sealed (PDF signature), with a certificate made by the server unless `SEAL_KEY` and `SEAL_CERTIFICATE` give another one, and a time stamp when `SEAL_TIMESTAMP_URL` is set. `GET /delivery/certificates` gives the certificates, to check a seal.

> The digital delivery is **not** a "lettre recommandée électronique". In France this name, or any name which could be confused with it, is only for the providers qualified by the ANSSI, with a fine of up to 375 000 € for a company (articles L. 100 and L. 101 of the code des postes et des communications électroniques). Keep the notices of the application.

**Electronic signatures**: a PDF document is signed on the device of a manager, or with a personal link and a code sent by email. Each person draws their signature. A page with the signatures is added, the document is sealed like the proofs of the letters, and the original is kept. The attendance sheet of an assembly is signed on paper or on a screen, never both. An organisation can also connect its account of a provider in its settings:

| | [Yousign](https://yousign.com) | [Docage](https://www.docage.com) | [DocuSign](https://www.docusign.com) |
|---|---|---|---|
| Company | French | French | American |
| Price | Subscription, with the API | Mostly by use: see its page of prices | Subscription |
| Trust | Qualified provider, on the French list | Not on this list by itself. Advanced signature by default | Not checked. Simple signature by default |
| Tests | A key of the test environment | A new account only makes tests, until its subscription | A free developer account, apart from the real one |

The people receive the emails of the provider. They confirm with a code sent by email, except with DocuSign, where the link of the email is enough. Docage needs another address for each person.

DocuSign needs an application of its "Apps and Keys" page: its integration key, an RSA key, the user ID, and `WEBSITE_ROOT` followed by `/` as redirect URI. The first connection answers with an address where this user agrees once. DocuSign has to approve the application before it works with a real account ("Go-Live").

> These are **simple** electronic signatures (article 1367 of the French civil code): valid, but who relies on one may have to prove who signed. Only a qualified provider gives more. The deed of a guarantor stays on paper, as they write a mention themselves.

**Text messages**: optional. An organisation connects its account of a provider in its settings, and pays it directly: [Brevo](https://www.brevo.com) or [OVHcloud](https://www.ovhcloud.com/fr/sms/), both French. They are only used by a manager, one time after the other: for a late payment (before the date, or a friendly reminder, never the formal notice), and for the participants who did not answer to an assembly. Only the mobile phones are used. The number of a co-owner is only visible when they share it, the one of a tenant is in the lease.

**Calendars of the users**: optional. A user connects their own calendar in their account with CalDAV: [Nextcloud](https://nextcloud.com), [iCloud](https://www.icloud.com), [Infomaniak](https://www.infomaniak.com) and others, with an application password. The dates they can see here are sent every hour to a separate calendar, "Syncoop". Nothing is read from it, and only what Syncoop wrote is changed or removed. Google Calendar and Outlook do not accept CalDAV: the page "Calendar" gives a file for them.

**Agency address books**. Administrators can enable the two CardDAV modules separately under Administration > Modules. Both start disabled.

- To read agency contacts on a device, open Contacts in the agency workspace and generate a CardDAV password. Use the displayed address, username and password. Each password is specific to one user and agency. Replacing or removing it stops future access. The device may retain downloaded names, email addresses and phone numbers. Serve `/carddav/` and `/.well-known/carddav` over HTTPS through the same proxy as CalDAV. The server provides read-only vCards and supports discovery, basic queries and multiget.
- To import contacts, select a portfolio entity and open Contacts > Import > CardDAV. Enter the full HTTPS collection URL, username and an application password. Syncoop reads the book once and previews up to 500 contacts within a 1 MiB response. Review validation and duplicate warnings before importing valid rows. Only the name, first email address and first telephone number are used. No credentials are saved and later changes do not propagate.

**Public listing feeds**. Agency owners can enable RSS and Atom separately in the website settings. Subscribe using the links in the website footer. Each feed contains at most 50 currently eligible public listings, ordered by the last publication edit. For example, `/agence/my-agency?feed=atom&type=rent` lists rentals and `/agence/my-agency?feed=rss&type=sale` lists sales. Switching off a format or the website stops access.

**Calendar server**: on by default, an administrator turns it off in "Administration > Modules". The calendar application of a user (iPhone, Mac, Thunderbird, DAVx⁵) reads their dates with CalDAV at `<WEBSITE_ROOT>/caldav/`, with a password made in their account, which gives nothing else. Nothing can be changed this way. It needs a website in HTTPS at the root of its address, whose proxy sends `/caldav` and `/.well-known/caldav` to the server, as in the `Caddyfile`.

**Copies on a drive**: optional. An organisation connects its own drive in its settings, and gets the documents of everything it manages. A user connects theirs in their account, and only gets what they can read as a co-owner or an associate: the shared documents, the ones for them, or both. The new documents are copied every hour, in a folder for each condominium or SCI and each year. Nothing is read from the drive, and nothing is removed from it.

- [Google Drive](https://drive.google.com) and [OneDrive](https://onedrive.live.com): the user presses "Connect" and accepts on the page of the service. The access is limited to the files made by Syncoop (`drive.file`), or to the folder of the application (`Files.ReadWrite.AppFolder`). Both are off until an administrator creates an application at Google or Microsoft, once for the server, and enters its identifiers in "Administration > Modules", which shows the steps. The redirect address is `<WEBSITE_ROOT>/drive/callback`.
- With WebDAV: [Nextcloud](https://nextcloud.com), [kDrive](https://www.infomaniak.com/kdrive) with an offer which includes it, and others. Use an application password.
- The addresses come from the users: the server refuses the ones of its own network. For a drive in this network, an administrator allows it in "Administration > Modules".

**Readings of the meters**: the CSV or Excel file of the company which reads them is imported in the page "Meters", which shows what will be saved first.

Some meters can also be read by themselves, about once a month. The modules are off by default ("Administration > Modules"):

| | [GRDF ADICT](https://sites.grdf.fr/web/portail-api-grdf-adict) (gas) | [Enedis Data Connect](https://datahub-enedis.fr/services-api/data-connect/) (electricity, Linky) | [Conso API](https://conso.boris.sh) (electricity, Linky) |
|---|---|---|---|
| For | An operator which is a company or an association: a free contract with GRDF is required | An operator which is a company with a contract with Enedis. Only for the meters of individuals: a condominium or a company cannot agree there | An individual who hosts the application, without any contract |
| Agreement | Given in the page "Meters" by the holder of the gas contract, or who represents them. GRDF tells the holder by email. The proof is kept for five years after its end, and given to GRDF when it checks | Given by the holder in their account of Enedis, for almost three years. They can only end it there | Given to Enedis on the site of Conso API, which returns a personal token |
| Readings | Indexes of the meter | What is used each day, added to the last reading | What is used each day, added to the last reading |

Conso API belongs to an individual and has no commitment. Its rule is one call a day by meter at most. The company which operates a site open to the public should have its own contract with Enedis: once both are on, only Enedis Data Connect is offered for a new meter. Enedis needs a return address, `<WEBSITE_ROOT>/meters/callback`, and has a test environment (setting of the module). There is no common service for the water: import the file of the company which reads the meters. Another service is a module of the kind `metering`, see `server/modules/contracts.js`.

**Payment of the charges**: each co-owner or tenant has a page with the amount due, the IBAN and the reference of the bank transfer. The payment by card is off by default, as the fees of the providers cannot be charged to the payer. With `CHARGE_PAYMENTS=true`, each condominium or SCI can connect its own [Stripe](https://stripe.com), [Mollie](https://www.mollie.com) or [PayPal](https://www.paypal.com) account, and the money goes directly to it.

**Self-hosting** is free. Leave `PLAN_PRICE` empty to use all Syncoop features, including Premium and Pro, without a subscription or a trial. Hosting and third-party services such as registered mail and electronic signatures may still cost money. You supply your own provider accounts.

**Hosted service (SaaS)** operators can set `PLAN_PRICE=60`, `PLAN_FREE_UNITS=5` and optionally `PLAN_PRO_PRICE=228` to enable portfolio pricing and the public estimator at `/tarifs`. The estimator and checkout use the same calculation. The demo uses these examples in euros excluding VAT for a full 12-month period (`PLAN_MONTHS`).

| Plan | Base per year | Included lots or properties | Annual supplements |
|---|---:|---:|---|
| Free, including SCIs and volunteer syndics | €0 | 5 | Upgrade to add more |
| Premium | €60 | 15 (`PLAN_INCLUDED_UNITS`) | €6 per additional unit (`PLAN_PRICE_UNIT`) |
| Pro for professional organisations | €228 | 50 (`PLAN_PRO_INCLUDED_UNITS`) | €2.40 per extra lot, €9.60 per extra rental property, €60 per manager or accountant excluding the owner |

The owner orders one subscription for the organisation. Its invoice stays with the organisation. Count lots and unsold properties across all active structures, including vacant properties. Count a property linked to a counted lot once. `PLAN_INCLUDE_ANNEXES=false` excludes ancillary units such as parking spaces and cellars. The allowance covers the most expensive units first. The number of structures, co-owners, associates and tenants does not affect the price.

Set Pro rates with `PLAN_PRO_PRICE_LOT`, `PLAN_PRO_PRICE_RENTAL` and `PLAN_PRO_PRICE_COLLABORATOR`. Optional activity fees (`PLAN_PRO_PRICE_SYNDIC`, `PLAN_PRO_PRICE_MANAGEMENT`, `PLAN_PRO_PRICE_LETTING`) apply once per enabled activity. Changes affect the next quote. Paid orders retain their quantities and prices. Automatic renewal stops when the supplement breakdown changes.

Trials apply to new organisations. Set `PLAN_TRIAL_DAYS` or, for professional organisations with Pro, `PLAN_PRO_TRIAL_DAYS`. Zero disables the trial. Expiry triggers no payment. Existing data remains accessible above the free limit, but further growth requires a subscription. Professional office tools become read-only without Pro.

Free features include accounting, votes and data export. Paid services include bank feeds and optional provider credits. Configure registered mail with `PLAN_MAIL_PROVIDER` (MySendingBox or Maileva) and electronic signatures with `PLAN_SIGN_PROVIDER` (Yousign, Docage or DocuSign). Check that your contracts allow customer use. Paid subscriptions share `PLAN_INCLUDED_LETTERS` letters and `PLAN_SIGNATURES` documents across the organisation. Trials grant no credits. Set `PLAN_LETTER_PRICE` to sell more letters. Long letters consume one credit per block of `PLAN_LETTER_PAGES` pages.

Existing SaaS deployments can leave `PLAN_FREE_UNITS` empty to keep per-structure Premium orders and legacy person, entity and letter rates. Review existing renewals before changing models.

A plan is paid with a bank transfer (`PLAN_IBAN` and optionally `PLAN_BIC`), that an administrator confirms in "Administration", or with a provider (`PLAN_STRIPE_KEY`, `PLAN_MOLLIE_KEY` or `PLAN_PAYPAL_CLIENT`). Renewal is manual by default. See docs/exploitation-saas.md for optional renewal via Stripe (card or SEPA), Mollie or PayPal. Without a plan, nothing else is limited.

The server asks the providers for the result of a payment: there is no webhook to configure, but `WEBSITE_ROOT` has to be the public address.

> The invoices of the plan are PDF files. A French company also has to send them through a registered platform once it is concerned (September 2027 for the small ones).

**Electronic invoices**: optional. Each condominium or SCI connects its own account of a French registered platform, [SUPER PDP](https://www.superpdp.tech), [B2Brouter](https://www.b2brouter.net) or [Qonto](https://qonto.com/fr), in its page "Electronic invoices". The server asks it every hour. Without one, an invoice can be downloaded, as a Factur-X file (a PDF with the data inside, PDF/A-3) or as its data only (CII, EN 16931).

**Reading of the invoices**: a manager gives the PDF or the photo of an invoice, and the expense (or the operation of an SCI) is filled in. They check it before anything is saved. The file stays attached, only for the managers, and an invoice which looks like a known one is reported.

- By default (`INVOICE_READER=local`) it is free, for everybody, and nothing leaves the server: the electronic data of the invoice first (Factur-X, CII or UBL inside the PDF), then the text of the PDF, then the recognition of the characters of a photo or a scan. The French data of the recognition is installed with the server. A photo takes a few seconds of a processor, one at a time.
- `INVOICE_READER=claude` with `INVOICE_READER_KEY` sends the document to the AI service of Anthropic instead. You pay each document: `INVOICE_READER_LIMIT` and `INVOICE_READER_TOTAL` limit them each month, and `INVOICE_READER_PLAN=true` keeps it for the paid plans. The manager is told where the document goes and can refuse. The electronic data is still read here, and the local reader takes over when the service fails.
- Another service is another module, see below.

> Before using an external service, check your contract with it, and add it to your processors (`VITE_LEGAL_STORAGE`): it can process the documents outside the European Union.

**Languages**: each organisation has a language for its documents, letters, text messages and emails to people without account. It is the one of the application when the organisation is created, and its owner can change it. The contracts and the receipts of the rentals are always in French. The notifications follow the language of each user.

**Joint ownership**: the owners of a rental in one's own name have shares, with a date for each change. What each one paid or received personally is compared to their part, and the page of the owners tells who owes what. The contracts name all of them. The deficits, the limit of 23,000 € and the professional status are followed by owner. The shares are the same for all the properties of an activity: create another one for other shares. A lot of a condominium can also have several owners: all of them can read, and their common representative is called to the assemblies and votes. Without a designated one, the convening letter goes to each owner.

**Pictures of the buildings**: off by default. With `PICTURES=panoramax,ign`, the picture of a building or of a property is searched from its address: the free pictures of the streets of [Panoramax](https://panoramax.fr), then the aerial photos of the IGN. `streetview` uses your own Google key, which is charged at each view, with a limit for each month: its pictures are never stored. French addresses only. A manager can ask for another one, give their own, or remove it, and can always add one without any service.

**Register of the condominiums**: the properties of a French condominium show what the national register says, from the open data. `REGISTER_SEARCH=false` removes this search. The figures of the yearly update are prepared here, to be copied on the site of the register. A syndic can also send them directly, with their number of declarant and a certificate:

1. Buy a client certificate "for a server" (RGS or eIDAS) from a certification authority. There is one for each declarant, for all its condominiums. A professional needs their SIREN in it.
2. Add the certificate, without its private key, on the [site of the register](https://www.registre-coproprietes.gouv.fr/aide/documentation-web-services): "Mon établissement", then the parameters of the web services.
3. In the properties of a condominium, open "Direct declaration" and paste the certificate with its private key. They are encrypted with `SECRETS_KEY`, and used for all the condominiums of the organisation.

To try it without certificate, ask the register for a code of its test environment.

**External REST API v1**. Enable REST API v1 in Administration > Modules. An agency owner can then open API v1 in the agency workspace and grant a partner read access to selected resources. See the [integration guide](docs/rest-api-v1.md) and [OpenAPI contract](docs/openapi-v1.json). The active module serves its own contract at `/api/v1/openapi.json`. Enable Swagger UI in its settings to browse `/api/v1/docs/`.

**OAuth integration guidelines**

Syncoop issues tokens through the shared [token engine](server/services/oauth/tokens.js) and [OAuth routes](server/routes/oauth.js). MCP uses user consent with PKCE and rotating refresh tokens. RESO uses partner credentials and limits access to the configured agency and transaction type. Each endpoint selects its audience on the server. Audience checks apply to lookup and revocation as well as issuance.

When adding an API, register its audience explicitly, reuse the existing grant flow and check current organisation permissions in the shared business services. Give external callers an explicit set of operations and fields. Keep the public contract versioned independently of the internal routes. Test rejection of tokens from every other audience.

When Syncoop connects to another provider, use the [OAuth client helpers](server/modules/oauthClient.js) with the module’s restricted HTTP transport. The provider adapter supplies its endpoints, scopes and any provider-specific processing.

**AI assistants**: off by default. An administrator turns them on in Administration > Modules, without a restart, or `MCP=true` does it on the server. The same page lists the connected assistants of all the users, and can disconnect them. A user can connect an assistant which supports the [Model Context Protocol](https://modelcontextprotocol.io) with the address `https://<address>/mcp`, and see or remove it in "Security". The website needs HTTPS.

- The assistant signs in with OAuth 2.1, made by this server (`server/services/OAuthService.js`): the user accepts on a page of the website, and chooses if it can also add data. Its tokens are not valid for the API. They end when the user changes their password.
- It has the rights of the user, at most. The tools are in `server/services/assistant/tools.js`. They read, add a task or an expense, and prepare operations as drafts. None deletes, pays, votes or sends.
- The email, phone number, postal address and IBAN fields are removed from the answers. The names and the amounts are not, nor what somebody wrote in a label or a note: they go to the provider of the assistant.

> None of these connections was tried with a real account: test each one with a test account first.

## Sign-in

- **Passkeys** replace the password: the user signs in with the fingerprint, the face or the code of their device, then can remove their password. They are made for the host name of `WEBSITE_ROOT`: when it changes, they do not work anymore. The website needs HTTPS (except on `localhost`).
- **A change of the sign-in** (email address, password, passkeys, second step, removal of the account) asks who it is again, and the user is told by email. The confirmation of a new account asks for its password: anybody could have registered with this address.
- **Two-step sign-in**, for the ones who keep a password: a code from an application, or by email when `SMTP_HOST` is set. An organisation can require it from its managers: a passkey is enough for it.
- A **session** renews itself while it is used. It ends after `SESSION_DAYS` days without use (7), and `SESSION_MAX_DAYS` days after the sign-in in any case (30). "Security" can sign out the other devices.

Without email, a user who loses everything needs an administrator. This is why the password can then only be removed with two passkeys.

## Modules

Everything which talks to an outside service is a module: a folder in `server/modules`, with its description. "Administration > Modules" shows them, with what each one receives and its last problem. An administrator turns them on or off and enters their settings there, without a restart. The privacy policy lists the active ones.

The settings of `.env` are the first ones: what is saved on the website replaces them, until "Back to the server settings". The new settings are tried with the service, and the administrator confirms who they are, before anything is saved. They are encrypted with `SECRETS_KEY`. With `MODULES_WEB=false`, only `.env` counts, and an administrator can only turn a module off. The paid plans stay in `.env`.

To add one:

1. Create `server/modules/<id>/index.js`. Its `id` is the name of the folder.

```js
import { createHttp, refuse } from '../http.js';
import { getSettings } from '../settings.js';

const service = { id: 'example', domains: ['api.example.com'] };
const { request } = createHttp(service);

export default {
  ...service,
  kind: 'geocoder', // What it does: the list is in contracts.js
  name: 'Example',
  website: 'https://example.com',
  data: ['place'], // What it receives, from the list `DATA` of contracts.js
  settings: [{ key: 'key', secret: true }], // The form of the administrators. Its texts are in client/src/plugins/module.js
  isDefault: () => false, // On without any choice of an administrator? Yes when it is missing
  async find(address) {
    const response = await request('https://api.example.com/search?' + new URLSearchParams({ q: address.street, key: getSettings('example').key }));
    if (!response.ok) {
      throw refuse(response.status);
    }
    const { longitude, latitude } = await response.json();
    return { longitude, latitude };
  }
};
```

2. Add it to the list of `server/modules/index.js`. The order is the one of the choices of the users.
3. Write a test with `useProviders` of `server/test/connectors.js`, which answers instead of the service.

`server/modules/contracts.js` says which functions each kind has to give. The server refuses to start when one is missing. `createHttp` only reaches the `domains` of the module, with limits of time and size, and tells the administrators about the problems. When the customers connect their own account, the module describes its `fields` and checks them with `check`: the settings page is made from them, and the accounts are encrypted.

**Private modules** stay out of this repository. Put each one in its own folder, `<folder>/<id>/index.js`, and set `MODULES_PATH` to this folder (with Docker, `MODULES_FOLDER`, which is `./private-modules` by default). The file gives a function, which receives the tools instead of importing them, and the texts are in the module:

```js
export default ({ createHttp, refuse, getSettings, RuleError }) => {
  const service = { id: 'example', domains: ['api.example.com'] };
  const { request } = createHttp(service);
  return {
    ...service,
    kind: 'geocoder',
    name: 'Example',
    description: { en: 'Our own search', fr: 'Notre propre recherche' },
    data: ['place'],
    settings: [{ key: 'key', secret: true, label: { en: 'Key', fr: 'Clé' } }],
    async find(address) { /* The same as above */ }
  };
};
```

It is off until an administrator turns it on. It comes before the other ones of its kind. The server reads this folder when it starts, and refuses to start when a module is not valid. The libraries of a module go in its own `node_modules`.

A module runs with all the rights of the server: read it before adding it. This is why nothing can be installed from the website. A new kind also needs its contract, its name in `client/src/plugins/module.js`, and the service which uses it.

## Daily management

The same pages and services are used by a condominium and an SCI: late payments, incidents and works, suppliers and contracts, maintenance log, works plan, meters, calendar, polls and letters. See `server/routes/condominium/management.js` and `client/src/views/management`.

- **Reminders are never sent alone**: the application proposes the next step, and a manager starts it. A formal notice is a document, sent afterwards as a registered letter.
- **Rents and charges** are updated in one step by a manager, from the list of the rentals. The new index (IRL, ILC, ILAT) is read from the public data of INSEE when the form opens (`RENT_INDEXES=false` removes it, and the index is entered), the new rent is calculated, and the recoverable expenses of the last year help to choose the provision. Nothing changes without the manager.
- **Interest and recovery costs** are never added alone either: after a formal notice, a manager checks the calculation, then adds them to what the person owes. The legal rate changes twice a year: a daily job reads the next one on service-public.fr (`LEGAL_RATES_SEARCH`), then an administrator confirms it in "Administration", or enters it. Until then, the managers can use it with the mark "not confirmed". If none was found, they are asked for it.
- The **works plan** shows the planned works of the next ten years. It follows the votes of the assemblies, creates the budget of the voted works, and compares the payments to the works fund with the smallest ones of the law.
- The readings of the meters become a share key, with a fixed part for the heating (30 % by default).
- A co-owner or an associate can report a problem and answer the polls. The managers choose what the others see.
- The documents can be PDF files, photos, and Word, Excel or LibreOffice files without macros. Only the content of the file decides what it is.
- On a phone, the website can be installed like an application. It only keeps a page saying that the network is missing: no data stays on the device.

## Automatic checks

The [Build workflow](.github/workflows/checks.yml) runs on pushes to `main` and pull requests. You can also start it manually from GitHub Actions. It tests the server, checks client lint and translations, builds the client, runs browser tests, validates both Compose configurations and tests a Docker installation, backup and restore. The README badge shows the result of the latest push to `main`.

## Quick start (Windows)

```
.\dev.ps1
```

This installs the dependencies if needed, then runs a database, the server and the client together. Open http://localhost:8080 and log in with `admin` / `admin`. Ctrl+C stops everything.

MongoDB doesn't need to be installed. The data and uploaded files are kept in `server/.dev`: delete this folder to start again from scratch. Use `-ApiPort` and `-ClientPort` to change the ports, or `-MongoUri` to use your own database, which must be a replica set too.

`.\dev.ps1 -Demo` adds a condominium with a closed financial year, an SCI that declares VAT and furnished and unfurnished rentals to an empty development database. The example accounts are `alice`, `bruno` and `chloe`, with the password `demo`.

With `-Demo`, open `/tarifs` to test Premium and Pro with sample prices and a fictitious bank transfer. Existing `PLAN_*` environment variables take precedence. No order or payment is created at startup. Running `.\dev.ps1` without `-Demo` leaves plan settings unchanged.

Sign in as `admin` and open **Cabinet du Parc → Grand Parc** to explore 300 lots in three buildings with 200 owners. The script also adds this professional organisation to the existing **Syndic de démonstration** example. Subsequent runs keep the data. To seed your own development database, run `npm run seed -- --demo --large` in `server`. Omit `--large` for the smaller examples. Seeding is disabled with `NODE_ENV=production`.

In **Suivi du cabinet**, select **Copropriétés** or **Lots** to export a selection or schedule one inspection per condominium. For a transfer of management, open **Mandats → Importer** and download the portfolio CSV template. Keep the structure IDs, remove unused lines and fill in the annual fee excluding VAT, VAT percentage, billing interval (1 or 3 months) and visits. The preview accepts CSV or XLSX with up to 500 mandates for existing structures. Confirming imports the entire batch together. It does not approve fees, issue invoices or create accounting entries.

The organisation owner can see configured structure and collaborator limits, the trial period and paid plan expiry dates. An organisation-wide Pro subscription and individual Premium subscriptions retain their existing eligibility rules. The read-only MCP tool `agency_summary` includes the end dates of visible syndic mandates when available.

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

## Agendas of the assemblies

A new assembly of a French condominium can start from an agenda ready to complete: annual assembly (general case, small one with a volunteer, cooperative, old building, new building), works, energy renovation, change of manager, rules, sale, lawsuit... They are in `server/services/assemblytemplates.js`, with the majority of each item, and their titles in `client/src/plugins/assembly.js`. An assembly cannot be published while something between brackets is not completed.

## Releases

A release is a tag such as `v1.0.0`:

```
git tag v1.0.0
git push origin v1.0.0
```

Before the first one, the models change freely and an old development database is thrown away. After it, a change of the format of the saved data needs a migration: `npm run migration` lists the models changed since the last release, and `npm run migration -- add <short-name>` creates the file. The rules are in `server/migrations/README.md`, and `npm test` checks them with the tags.

An older version refuses to start on a database changed by a newer one: to go back, restore the backup made before the update.

## Personal data

A user can download their data and delete their account by themselves. Every day, the server also removes old notifications, accounts never confirmed, and the email and phone of former tenants: see `RETENTION_*` in `server/.env.example`.

`docs` has the points to check with a lawyer and an accountant, in French. Legal pages list reviewers in client/src/plugins/legal.js. The legal notice page lists the `VITE_LEGAL_*` settings which are still missing.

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
