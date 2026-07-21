const fs = require('fs');
const path = require('path');
const express = require('express');
const cors = require('cors');
const webpush = require('web-push');
const cron = require('node-cron');

// ---- config -----------------------------------------------------------
require('dotenv').config();

const PORT = process.env.PORT || 3000;
const DB_PATH = path.join(__dirname, 'db.json');

const VAPID_PUBLIC_KEY = process.env.VAPID_PUBLIC_KEY;
const VAPID_PRIVATE_KEY = process.env.VAPID_PRIVATE_KEY;
const VAPID_SUBJECT = process.env.VAPID_SUBJECT || 'mailto:admin@example.com';

if (!VAPID_PUBLIC_KEY || !VAPID_PRIVATE_KEY) {
  console.error('\nMissing VAPID keys. Run `node generate-vapid.js` first and put the keys in .env\n');
  process.exit(1);
}

webpush.setVapidDetails(VAPID_SUBJECT, VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY);

// ---- tiny JSON "database" ---------------------------------------------
function loadDB() {
  if (!fs.existsSync(DB_PATH)) {
    fs.writeFileSync(DB_PATH, JSON.stringify({ subscriptions: [], reminders: [] }, null, 2));
  }
  return JSON.parse(fs.readFileSync(DB_PATH, 'utf-8'));
}

function saveDB(db) {
  fs.writeFileSync(DB_PATH, JSON.stringify(db, null, 2));
}

// ---- app ----------------------------------------------------------------
const app = express();
app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, '..', 'public')));

// Give the frontend the public key so it can subscribe
app.get('/api/vapid-public-key', (req, res) => {
  res.json({ publicKey: VAPID_PUBLIC_KEY });
});

// Save (or update) a push subscription for this device
app.post('/api/subscribe', (req, res) => {
  const subscription = req.body;
  if (!subscription || !subscription.endpoint) {
    return res.status(400).json({ error: 'invalid subscription' });
  }
  const db = loadDB();
  const exists = db.subscriptions.find(s => s.endpoint === subscription.endpoint);
  if (!exists) {
    db.subscriptions.push(subscription);
    saveDB(db);
  }
  res.status(201).json({ ok: true });
});

// List reminders belonging to a device (identified by its subscription endpoint)
app.get('/api/reminders', (req, res) => {
  const { endpoint } = req.query;
  const db = loadDB();
  const reminders = db.reminders
    .filter(r => r.endpoint === endpoint)
    .sort((a, b) => new Date(a.datetime) - new Date(b.datetime));
  res.json(reminders);
});

// Create a reminder
app.post('/api/reminders', (req, res) => {
  const { title, message, datetime, endpoint } = req.body;
  if (!title || !datetime || !endpoint) {
    return res.status(400).json({ error: 'title, datetime and endpoint are required' });
  }
  const db = loadDB();
  const reminder = {
    id: Date.now().toString(36) + Math.random().toString(36).slice(2, 7),
    title,
    message: message || '',
    datetime,
    endpoint,
    sent: false,
    createdAt: new Date().toISOString()
  };
  db.reminders.push(reminder);
  saveDB(db);
  res.status(201).json(reminder);
});

// Delete a reminder
app.delete('/api/reminders/:id', (req, res) => {
  const db = loadDB();
  db.reminders = db.reminders.filter(r => r.id !== req.params.id);
  saveDB(db);
  res.json({ ok: true });
});

// ---- the part that actually fires notifications, even with Chrome closed ----
// Every 20 seconds: find reminders whose time has passed and haven't been sent yet,
// push a real Web Push notification to the browser's push service (Google's / Mozilla's
// servers), which wakes the browser up and shows the notification — no open tab needed.
cron.schedule('*/20 * * * * *', async () => {
  const db = loadDB();
  const now = new Date();
  let changed = false;

  for (const reminder of db.reminders) {
    if (reminder.sent) continue;
    if (new Date(reminder.datetime) > now) continue;

    const sub = db.subscriptions.find(s => s.endpoint === reminder.endpoint);
    if (!sub) {
      reminder.sent = true; // orphaned reminder, no subscription to send to
      changed = true;
      continue;
    }

    const payload = JSON.stringify({
      title: reminder.title,
      body: reminder.message,
      id: reminder.id
    });

    try {
      await webpush.sendNotification(sub, payload);
    } catch (err) {
      // 410/404 means the subscription is gone (user uninstalled / cleared data)
      if (err.statusCode === 404 || err.statusCode === 410) {
        db.subscriptions = db.subscriptions.filter(s => s.endpoint !== sub.endpoint);
      } else {
        console.error('Push failed:', err.message);
      }
    }

    reminder.sent = true;
    changed = true;
  }

  if (changed) saveDB(db);
});

app.listen(PORT, () => {
  console.log(`Reminder server running on http://localhost:${PORT}`);
});
