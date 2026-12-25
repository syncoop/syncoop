// Ask the server of this machine for its state: fails when something does not work. A late job does not mean that the server must restart.
const response = await fetch('http://127.0.0.1:' + (process.env.PORT || 4000) + '/health');
const { checks } = await response.json();
console.log(JSON.stringify(checks));
process.exit(checks.database === 'ok' && checks.files === 'ok' ? 0 : 1);
