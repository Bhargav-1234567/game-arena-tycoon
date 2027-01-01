const player = document.querySelector('#player');
const statusLine = document.querySelector('[role=status]');
const table = document.querySelector('table');
const body = table.querySelector('tbody');
let generation = 0;
function clearLookup() {
  generation++;
  table.hidden = true;
  statusLine.textContent = '';
  body.replaceChildren();
}
document.querySelector('button').onclick = () => { player.value = ''; clearLookup(); };
player.oninput = clearLookup;
async function lookup({ credential }) {
  clearLookup();
  if (!player.reportValidity()) return;
  const current = generation;
  try {
    const response = await fetch('/api/support/lookup', {
      method: 'POST', credentials: 'omit', cache: 'no-store',
      headers: { 'Content-Type': 'application/json', 'X-Player-Id': player.value },
      body: JSON.stringify({ idToken: credential })
    });
    if (!response.ok) throw new Error();
    const item = await response.json();
    if (current !== generation) return;
    statusLine.textContent = item.id + ' · Purchased diamonds ' + item.purchased + ' · ' +
      (item.review ? 'Refund review' : 'Active') + ' · Owned ' + (item.owned.join(', ') || 'none');
    for (const row of item.transactions) {
      const tr = body.insertRow();
      for (const value of [row.createdAt, row.revision, row.product || 'Spend', row.credit, row.debit, row.balance]) {
        tr.insertCell().textContent = value;
      }
    }
    table.hidden = false;
  } catch { if (current === generation) statusLine.textContent = 'Check the ID and support permissions.'; }
}
fetch('./client').then(response => response.json()).then(({ client }) => {
  google.accounts.id.initialize({ client_id: client, callback: lookup, auto_select: false });
  google.accounts.id.renderButton(document.querySelector('#signin'), { theme: 'filled_blue', size: 'large' });
}).catch(() => { statusLine.textContent = 'Google sign-in unavailable.'; });
