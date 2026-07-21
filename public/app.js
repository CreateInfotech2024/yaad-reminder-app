// ---------- Helpers ----------
const $ = (sel) => document.querySelector(sel);

function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('show');
  setTimeout(() => t.classList.remove('show'), 2600);
}

function urlBase64ToUint8Array(base64String) {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = atob(base64);
  return Uint8Array.from([...rawData].map((c) => c.charCodeAt(0)));
}

const gujDays = ['રવિ', 'સોમ', 'મંગળ', 'બુધ', 'ગુરુ', 'શુક્ર', 'શનિ'];
const gujMonths = ['જાન્યુ', 'ફેબ્રુ', 'માર્ચ', 'એપ્રિલ', 'મે', 'જૂન', 'જુલાઈ', 'ઑગસ્ટ', 'સપ્ટે', 'ઑક્ટો', 'નવે', 'ડિસે'];

function formatDayLabel(date) {
  const today = new Date();
  const tomorrow = new Date();
  tomorrow.setDate(today.getDate() + 1);
  const sameDay = (a, b) => a.toDateString() === b.toDateString();
  if (sameDay(date, today)) return 'આજે';
  if (sameDay(date, tomorrow)) return 'આવતીકાલે';
  return `${gujDays[date.getDay()]}, ${date.getDate()} ${gujMonths[date.getMonth()]}`;
}

function formatTime(date) {
  return date.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true });
}

function repeatLabel(r) {
  return { daily: 'દરરોજ પુનરાવર્તિત', weekly: 'દર અઠવાડિયે પુનરાવર્તિત', monthly: 'દર મહિને પુનરાવર્તિત' }[r] || '';
}

// ---------- Live clock ----------
function tickClock() {
  $('#liveClock').textContent = formatTime(new Date());
}
setInterval(tickClock, 1000);
tickClock();

// ---------- Reminders state ----------
let reminders = [];

async function loadReminders() {
  const res = await fetch('/api/reminders');
  reminders = await res.json();
  renderAll();
}

function renderAll() {
  renderHero();
  renderTimeline();
}

function renderHero() {
  const upcoming = reminders
    .filter((r) => new Date(r.datetime) > new Date())
    .sort((a, b) => new Date(a.datetime) - new Date(b.datetime))[0];

  if (!upcoming) {
    $('#heroTitle').textContent = 'બધું શાંત છે';
    $('#heroSub').textContent = 'કોઈ આગામી રિમાઇન્ડર નથી';
    $('#heroCountdown').textContent = '';
    return;
  }

  $('#heroTitle').textContent = upcoming.title;
  const d = new Date(upcoming.datetime);
  $('#heroSub').textContent = `${formatDayLabel(d)} · ${formatTime(d)}${upcoming.note ? ' · ' + upcoming.note : ''}`;
  updateCountdown(d);
}

let countdownTarget = null;
function updateCountdown(date) {
  countdownTarget = date;
}
setInterval(() => {
  if (!countdownTarget) return;
  const diff = countdownTarget - new Date();
  const el = $('#heroCountdown');
  if (diff <= 0) {
    el.textContent = 'હમણાં જ';
    return;
  }
  const h = Math.floor(diff / 3600000);
  const m = Math.floor((diff % 3600000) / 60000);
  const s = Math.floor((diff % 60000) / 1000);
  el.textContent = `${h > 0 ? h + ' કલાક ' : ''}${m} મિનિટ ${s} સેકન્ડ બાકી`;
}, 1000);

function renderTimeline() {
  const timeline = $('#timeline');
  const empty = $('#emptyState');
  timeline.innerHTML = '';

  if (reminders.length === 0) {
    empty.hidden = false;
    return;
  }
  empty.hidden = true;

  const sorted = [...reminders].sort((a, b) => new Date(a.datetime) - new Date(b.datetime));
  const groups = new Map();
  for (const r of sorted) {
    const d = new Date(r.datetime);
    const key = d.toDateString();
    if (!groups.has(key)) groups.set(key, { label: formatDayLabel(d), items: [] });
    groups.get(key).items.push(r);
  }

  for (const [, group] of groups) {
    const groupEl = document.createElement('div');
    groupEl.className = 'day-group';

    const labelEl = document.createElement('div');
    labelEl.className = 'day-label';
    labelEl.textContent = group.label;
    groupEl.appendChild(labelEl);

    for (const r of group.items) {
      const d = new Date(r.datetime);
      const isPast = d < new Date() && r.repeat === 'none';

      const node = document.createElement('div');
      node.className = 'reminder-node' + (isPast ? ' past' : '');
      node.innerHTML = `
        <div class="reminder-main">
          <span class="reminder-time">${formatTime(d)}</span>
          <span class="reminder-title">${escapeHtml(r.title)}</span>
          ${r.note ? `<span class="reminder-note">${escapeHtml(r.note)}</span>` : ''}
          ${r.repeat !== 'none' ? `<span class="reminder-repeat">↻ ${repeatLabel(r.repeat)}</span>` : ''}
        </div>
        <div class="reminder-actions">
          <button class="btn btn-danger-ghost" data-del="${r.id}">કાઢી નાખો</button>
        </div>
      `;
      groupEl.appendChild(node);
    }
    timeline.appendChild(groupEl);
  }

  timeline.querySelectorAll('[data-del]').forEach((btn) => {
    btn.addEventListener('click', () => deleteReminder(btn.dataset.del));
  });
}

function escapeHtml(str) {
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}

// ---------- Form ----------
$('#reminderForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const title = $('#title').value.trim();
  const note = $('#note').value.trim();
  const datetimeLocal = $('#datetime').value;
  const repeat = $('#repeat').value;

  if (!title || !datetimeLocal) return;

  const datetime = new Date(datetimeLocal).toISOString();

  const res = await fetch('/api/reminders', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ title, note, datetime, repeat }),
  });

  if (res.ok) {
    e.target.reset();
    toast('રિમાઇન્ડર સેવ થયું ✓');
    loadReminders();
  } else {
    toast('કંઈક ખોટું થયું, ફરી પ્રયત્ન કરો');
  }
});

async function deleteReminder(id) {
  await fetch(`/api/reminders/${id}`, { method: 'DELETE' });
  toast('રિમાઇન્ડર કાઢી નાખ્યું');
  loadReminders();
}

// ---------- Push notification setup ----------
async function initPush() {
  if (!('serviceWorker' in navigator) || !('PushManager' in window)) {
    console.warn('Push notifications આ browser support નથી કરતું');
    return;
  }

  const reg = await navigator.serviceWorker.register('/service-worker.js');

  if (Notification.permission === 'granted') {
    await ensureSubscribed(reg);
  } else if (Notification.permission !== 'denied') {
    $('#notifyBanner').hidden = false;
  }
}

async function ensureSubscribed(reg) {
  let sub = await reg.pushManager.getSubscription();
  if (!sub) {
    const res = await fetch('/api/vapid-public-key');
    const { publicKey } = await res.json();
    sub = await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(publicKey),
    });
  }
  await fetch('/api/subscribe', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(sub),
  });
}

$('#enableNotifyBtn').addEventListener('click', async () => {
  const permission = await Notification.requestPermission();
  if (permission === 'granted') {
    const reg = await navigator.serviceWorker.ready;
    await ensureSubscribed(reg);
    $('#notifyBanner').hidden = true;
    toast('Notification ચાલુ થયું ✓');
  } else {
    toast('Notification ની પરવાનગી ન મળી');
  }
});

// ---------- Init ----------
(function setDefaultDateTime() {
  const now = new Date(Date.now() + 5 * 60000); // 5 minute pachi ni default value
  const pad = (n) => String(n).padStart(2, '0');
  const local = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}T${pad(now.getHours())}:${pad(now.getMinutes())}`;
  $('#datetime').value = local;
})();

loadReminders();
initPush();
