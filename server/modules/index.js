import agencyreply from './agencyreply/index.js';
import localcaptcha from './localcaptcha/index.js';
import recaptcha from './recaptcha/index.js';
import dossierfacile from './dossierfacile/index.js';
import socialshare from './socialshare/index.js';
import facebook from './facebook/index.js';
import instagram from './instagram/index.js';
import linkedin from './linkedin/index.js';
import listingexport from './listingexport/index.js';
import anah from './anah/index.js';
import ar24 from './ar24/index.js';
import b2brouter from './b2brouter/index.js';
import brevo from './brevo/index.js';
import caldav from './caldav/index.js';
import carddav from './carddav/index.js';
import carddavserver from './carddavserver/index.js';
import externalapi from './externalapi/index.js';
import caldavserver from './caldavserver/index.js';
import cecurity from './cecurity/index.js';
import openaiinvoice from './openaiinvoice/index.js';
import mistralinvoice from './mistralinvoice/index.js';
import claude from './claude/index.js';
import anthropicai from './anthropicai/index.js';
import hubspot from './hubspot/index.js';
import pipedrive from './pipedrive/index.js';
import salesforce from './salesforce/index.js';
import reso from './reso/index.js';
import openai from './openai/index.js';
import mistral from './mistral/index.js';
import consoapi from './consoapi/index.js';
import config from '../config.js';
import { checkModule } from './contracts.js';
import { describeModule } from './descriptions.js';
import digiposte from './digiposte/index.js';
import docage from './docage/index.js';
import docusign from './docusign/index.js';
import enablebanking from './enablebanking/index.js';
import buildingprices from './buildingprices/index.js';
import notairesinsee from './notairesinsee/index.js';
import rentalyield from './rentalyield/index.js';
import dpe from './dpe/index.js';
import cadastre from './cadastre/index.js';
import urbanisme from './urbanisme/index.js';
import proximite from './proximite/index.js';
import rentpeers from './rentpeers/index.js';
import loyers from './loyers/index.js';
import commune from './commune/index.js';
import georisques from './georisques/index.js';
import dvf from './dvf/index.js';
import enedis from './enedis/index.js';
import geoplateforme from './geoplateforme/index.js';
import googledrive from './googledrive/index.js';
import grdf from './grdf/index.js';
import ign from './ign/index.js';
import maileva from './maileva/index.js';
import mcp from './mcp/index.js';
import mollie from './mollie/index.js';
import mysendingbox from './mysendingbox/index.js';
import onedrive from './onedrive/index.js';
import ovhsms from './ovhsms/index.js';
import panoramax from './panoramax/index.js';
import paypal from './paypal/index.js';
import { loadPrivate } from './private.js';
import insee from './insee/index.js';
import qonto from './qonto/index.js';
import qontobank from './qontobank/index.js';
import registersearch from './registersearch/index.js';
import servicepublic from './servicepublic/index.js';
import { known } from './settings.js';
import smtp from './smtp/index.js';
import streetview from './streetview/index.js';
import stripe from './stripe/index.js';
import superpdp from './superpdp/index.js';
import timestamp from './timestamp/index.js';
import webdav from './webdav/index.js';
import yousign from './yousign/index.js';

/**
 * Everything which talks to an outside service, or which one can connect to, in the order shown to the users: the private ones of this server first, as
 * only the first active one of some kinds is used. Each one is a folder with its description: see README.md. The rest
 * of the application asks the service `module` for the ones of a kind, and never names them.
 */
export const modules = [
  ...await loadPrivate(config.modules.directory),
  agencyreply, localcaptcha, recaptcha, dossierfacile, hubspot, pipedrive, salesforce, reso, anthropicai, openai, mistral, listingexport, socialshare, facebook, instagram, linkedin,
  digiposte, cecurity, commune, georisques, dpe, cadastre, urbanisme, proximite, rentpeers, loyers, dvf, notairesinsee, buildingprices, rentalyield,
  ar24, mysendingbox, maileva, yousign, docage, docusign, brevo, ovhsms, googledrive, onedrive, webdav, caldav, grdf, enedis, consoapi, mollie, stripe, paypal, superpdp, b2brouter, qonto, claude, mistralinvoice, openaiinvoice, enablebanking, qontobank, registersearch, anah, geoplateforme, panoramax, streetview, ign, servicepublic, insee, timestamp, smtp, mcp, externalapi, caldavserver, carddavserver, carddav
].map(describeModule).map(checkModule);

for (const module of modules) {
  if (known.has(module.id)) {
    throw new Error('Two modules have the same identifier: ' + module.id);
  }
  known.set(module.id, module);
}
