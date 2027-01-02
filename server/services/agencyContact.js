/* global document, localStorage, location, fetch, FormData */
const form = document.querySelector('#contact');
const frame = form.querySelector('iframe');
const button = form.querySelector('button');
const statusLine = form.querySelector('[role=status]');
let token;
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
    if (!token) body.captcha = frame.contentWindow.proof;
    const response = await fetch(location.pathname + location.search, {
      method: 'POST', headers, body: JSON.stringify(body), redirect: 'error'
    });
    if (response.status === 401) token = null;
    if (response.status === 204) {
      form.reset();
      frame.hidden = button.hidden = true;
      statusLine.textContent = 'Votre message a été transmis à l’agence.';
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
