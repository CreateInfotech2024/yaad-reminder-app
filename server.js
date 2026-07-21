require('dotenv').config();
const fs = require('fs');
const path = require('path');
const express = require('express');
const cors = require('cors');
const cron = require('node-cron');
const webpush = require('web-push');
const { nanoid } = require('nanoid');

const app = express();
const PORT = process.env.PORT || 3000;

// ---------- File-based storage (kaano database ni jarur nathi, personal use mate) ----------
const DATA_DIR = path.join(__dirname, 'data');
const REMINDERS_FILE = path.join(DATA_DIR, 'reminders.json');
const SUBS_FILE = path.join(DATA_DIR, 'subscriptions.json');

if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
if (!fs.existsSync(REMINDERS_FILE)) fs.writeFileSync(REMINDERS_FILE, '[]');
if (!fs.existsSync(SUBS_FILE)) fs.writeFileSync(SUBS_FILE, '[]');

function readJSON(file) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf-8'));
  } catch (e) {
    return [];
  }
}
function writeJSON(file, data) {
  fs.writeFileSync(file, JSON.stringify(data, null, 2));
}

// ---------- VAPID / web-push setup ----------
const VAPID_PUBLIC_KEY = process.env.VAPID_PUBLIC_KEY;
const VAPID_PRIVATE_KEY = process.env.VAPID_PRIVATE_KEY;
const VAPID_CONTACT_EMAIL = process.env.VAPID_CONTACT_EMAIL || 'mailto:admin@example.com';

if (!VAPID_PUBLIC_KEY || !VAPID_PRIVATE_KEY) {
  console.error('\n[ERROR] VAPID keys .env file ma nathi malya.');
  console.error('Pehla aa chalavo:  npm run generate-vapid');
  console.error('Pachi ".env.example" ne ".env" ma copy kari, keys tema paste karo.\n');
  process.exit(1);
}

webpush.setVapidDetails(VAPID_CONTACT_EMAIL, VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY);

// ---------- Middleware ----------
app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// ---------- API: VAPID public key (frontend subscribe karva mate joie) ----------
app.get('/api/vapid-public-key', (req, res) => {
  res.json({ publicKey: VAPID_PUBLIC_KEY });
});

// ---------- API: Push subscription save/remove ----------
app.post('/api/subscribe', (req, res) => {
  const subscription = req.body;
  if (!subscription || !subscription.endpoint) {
    return res.status(400).json({ error: 'Invalid subscription' });
  }
  const subs = readJSON(SUBS_FILE);
  const exists = subs.find((s) => s.endpoint === subscription.endpoint);
  if (!exists) {
    subs.push(subscription);
    writeJSON(SUBS_FILE, subs);
  }
  res.status(201).json({ ok: true });
});

app.post('/api/unsubscribe', (req, res) => {
  const { endpoint } = req.body;
  let subs = readJSON(SUBS_FILE);
  subs = subs.filter((s) => s.endpoint !== endpoint);
  writeJSON(SUBS_FILE, subs);
  res.json({ ok: true });
});

// ---------- API: Reminders CRUD ----------
app.get('/api/reminders', (req, res) => {
  const reminders = readJSON(REMINDERS_FILE).sort(
    (a, b) => new Date(a.datetime) - new Date(b.datetime)
  );
  res.json(reminders);
});

app.post('/api/reminders', (req, res) => {
  const { title, note, datetime, repeat } = req.body;
  if (!title || !datetime) {
    return res.status(400).json({ error: 'title and datetime required' });
  }
  const reminders = readJSON(REMINDERS_FILE);
  const newReminder = {
    id: nanoid(10),
    title,
    note: note || '',
    datetime, // ISO string, browser na local timezone thi banelu
    repeat: repeat || 'none', // none | daily | weekly | monthly
    sent: false,
    createdAt: new Date().toISOString(),
  };
  reminders.push(newReminder);
  writeJSON(REMINDERS_FILE, reminders);
  res.status(201).json(newReminder);
});

app.put('/api/reminders/:id', (req, res) => {
  const reminders = readJSON(REMINDERS_FILE);
  const idx = reminders.findIndex((r) => r.id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: 'not found' });
  const { title, note, datetime, repeat } = req.body;
  reminders[idx] = {
    ...reminders[idx],
    title: title ?? reminders[idx].title,
    note: note ?? reminders[idx].note,
    datetime: datetime ?? reminders[idx].datetime,
    repeat: repeat ?? reminders[idx].repeat,
    sent: false, // edit thay etle punah alert karvu
  };
  writeJSON(REMINDERS_FILE, reminders);
  res.json(reminders[idx]);
});

app.delete('/api/reminders/:id', (req, res) => {
  let reminders = readJSON(REMINDERS_FILE);
  reminders = reminders.filter((r) => r.id !== req.params.id);
  writeJSON(REMINDERS_FILE, reminders);
  res.json({ ok: true });
});

// ---------- Push sending helper ----------
async function sendPushToAll(payload) {
  const subs = readJSON(SUBS_FILE);
  const stillValid = [];
  for (const sub of subs) {
    try {
      await webpush.sendNotification(sub, JSON.stringify(payload));
      stillValid.push(sub);
    } catch (err) {
      // 410/404 etle subscription have valid nathi (browser thi remove thai gayu hase)
      if (err.statusCode !== 410 && err.statusCode !== 404) {
        stillValid.push(sub);
      }
      console.warn('Push failed for one subscription:', err.statusCode || err.message);
    }
  }
  writeJSON(SUBS_FILE, stillValid);
}

// ---------- Cron: dar minute reminders check kare che ----------
function nextOccurrence(datetime, repeat) {
  const d = new Date(datetime);
  if (repeat === 'daily') d.setDate(d.getDate() + 1);
  else if (repeat === 'weekly') d.setDate(d.getDate() + 7);
  else if (repeat === 'monthly') d.setMonth(d.getMonth() + 1);
  return d.toISOString();
}

cron.schedule('* * * * *', async () => {
  const reminders = readJSON(REMINDERS_FILE);
  const now = new Date();
  let changed = false;

  for (const r of reminders) {
    if (r.sent) continue;
    const due = new Date(r.datetime);
    if (due <= now) {
      await sendPushToAll({
        title: r.title,
        body: r.note || 'Tamaru reminder time thai gayu che!',
        id: r.id,
      });
      changed = true;
      if (r.repeat && r.repeat !== 'none') {
        r.datetime = nextOccurrence(r.datetime, r.repeat);
        r.sent = false;
      } else {
        r.sent = true;
      }
    }
  }

  if (changed) writeJSON(REMINDERS_FILE, reminders);
});

app.listen(PORT, () => {
  console.log(`Reminder server chalu che: http://localhost:${PORT}`);
});
