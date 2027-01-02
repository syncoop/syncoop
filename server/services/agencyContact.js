/* global document, localStorage, location, fetch, FormData */
const form = document.querySelector('#contact');
const frame = form.querySelector('iframe');
const button = form.querySelector('button');
const statusLine = form.querySelector('[role=status]');
let token;
const action = location.hash.match(/^#(reply|confirm|stop)=([a-f0-9]{48})$/);
const subscribe = form.elements.namedItem('alert');
const notice = form.querySelector('iframe + p');
function mode() {
  const subscribing = subscribe?.checked && !action;
  const managing = action && action[1] !== 'reply';
  for (const field of form.querySelectorAll('input,textarea,select')) {
    const hide = action ? managing || field.name !== 'text' : subscribing && !['alert', 'email'].includes(field.name);
    field.disabled = !!hide;
    field.closest('label').hidden = !!hide;
    field.closest('label').style.display = hide ? 'none' : '';
  }
  notice.hidden = !!action || subscribing;
  button.textContent = managing ? (action[1] === 'stop' ? 'Me désabonner' : 'Confirmer mon alerte') :
    subscribing ? 'Recevoir un e-mail de confirmation' : 'Envoyer le message';
}
if (action) {
  history.replaceState(null, '', location.pathname + location.search + '#contact');
  form.querySelector('h2').textContent = action[1] === 'reply' ? 'Répondre à l’agence' : 'Alerte immobilière';
  form.scrollIntoView();
}
if (subscribe) {
  subscribe.onchange = mode;
  document.querySelector('#subscribe').onclick = () => { subscribe.checked = true; mode(); };
}
mode();
try {
  if (location.origin === new URL(form.dataset.account).origin) token = JSON.parse(localStorage.getItem('user'))?.accessToken;
} catch { /* Storage may be disabled. */ }

function refresh() {
  frame.hidden = true;
  if (!token) frame.src = '/captcha/contact';
}
frame.onload = () => { frame.hidden = !frame.contentDocument?.body?.childElementCount; };
refresh();
button.disabled = false;
form.onsubmit = async event => {
  event.preventDefault();
  button.disabled = true;
  statusLine.textContent = 'Envoi en cours…';
  try {
    const headers = { 'Content-Type': 'application/json' };
    if (token) headers.Authorization = 'Bearer ' + token;
    const body = Object.fromEntries(new FormData(form));
    for (const field of Object.keys(body)) if (!body[field]) delete body[field];
    if (action?.[1] === 'reply') body.reply = action[2];
    else if (action) Object.assign(body, { alert: action[1], key: action[2] });
    if (!token) body.captcha = frame.contentWindow.proof;
    const response = await fetch(location.pathname + location.search, {
      method: 'POST', headers, body: JSON.stringify(body), redirect: 'error'
    });
    if (response.status === 401) token = null;
    if (response.status === 204) {
      form.reset();
      frame.hidden = button.hidden = true;
      statusLine.textContent = ({ subscribe: 'Consultez votre messagerie pour confirmer votre alerte.',
        confirm: 'Votre alerte est activée.', stop: 'Votre désabonnement est enregistré.' })[body.alert] || 'Votre message a été transmis à l’agence.';
      for (const label of form.querySelectorAll('label')) label.style.display = 'none';
      notice.hidden = true;
      return;
    }
    statusLine.textContent = response.status === 429 ? 'Trop de tentatives. Réessayez plus tard.' :
      'Envoi impossible. Vérifiez vos coordonnées et le code de sécurité, puis réessayez.';
  } catch {
    statusLine.textContent = 'Connexion impossible. Réessayez dans quelques instants.';
  }
  refresh();
  button.disabled = false;
};
