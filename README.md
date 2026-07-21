# Yaad — Reminder Web App

Chrome સાવ બંધ હોય તોય reminder notification મળે એવી personal reminder web app.
Mobile અને Desktop બંને પર responsive.

## આ કેવી રીતે કામ કરે છે

1. **Web Push** technology વાપરે છે — તમારો browser (Chrome) એક "subscription" બનાવે છે,
   જે OS ના push service (Google/FCM) સાથે જોડાયેલી હોય છે.
2. Backend server (Node.js) દર મિનિટે check કરે છે કે કોઈ reminder નો સમય થયો છે કે નહીં,
   અને થયો હોય તો push notification મોકલે છે.
3. Notification OS દ્વારા આવે છે — એટલે **Chrome ની process પણ ચાલુ ન હોય તોય** notification મળે
   (જેમ WhatsApp Web ના notification મળે છે, બસ એ જ ટેકનોલોજી).

### જરૂરી શરતો (અગત્યનું)
- Backend server **24 કલાક ચાલુ** રહેવું જોઈએ (તમારા laptop પર નહીં — ઇન્ટરનેટ પર deploy કરવું પડશે).
- Server ને **HTTPS** domain જોઈએ (push notifications http પર કામ નથી કરતા) — deploy કરો ત્યારે એ આપોઆપ મળે છે.
- **iPhone/iOS** પર: Safari માં site ખોલી "Add to Home Screen" કરવું જરૂરી છે (iOS 16.4+), પછી જ notification મળે.
- **Android**: Chrome માં ખોલો, notification permission આપો — બસ, કામ થઈ જશે (install ફરજિયાત નથી, પણ સારું રહેશે).
- **Desktop**: Notification permission આપો. Chrome બંધ હોય તોય મળશે (OS level push છે).

---

## Step 1 — Local રીતે ચલાવીને જુઓ (વૈકલ્પિક)

```bash
npm install
npm run generate-vapid        # keys generate થશે, નીચે print થશે
cp .env.example .env          # પછી .env ખોલી keys paste કરો
npm start                     # http://localhost:3000 પર ચાલશે
```

Local રીતે ચલાવો ત્યારે "Chrome બંધ હોય તોય" કામ નહીં કરે (કારણ કે તમારું laptop જ server છે).
એ ફક્ત ત્યારે જ કામ કરશે જ્યારે server ને ઇન્ટરનેટ પર (નીચે મુજબ) deploy કરશો.

---

## Step 2 — Internet પર Deploy કરો (જરૂરી)

**Render.com** સૌથી સહેલું છે. Steps:

1. આ આખું folder GitHub repo માં push કરો (GitHub account ફ્રી માં બને છે).
2. [render.com](https://render.com) પર જઈ "New → Web Service" પસંદ કરો, તમારો GitHub repo connect કરો.
3. Settings:
   - **Build command:** `npm install`
   - **Start command:** `npm start`
4. "Environment" tab માં આ variables ઉમેરો (`npm run generate-vapid` થી મળેલી keys):
   - `VAPID_PUBLIC_KEY`
   - `VAPID_PRIVATE_KEY`
   - `VAPID_CONTACT_EMAIL` = `mailto:tamaru-email@example.com`
5. Deploy કરો. થોડી મિનિટોમાં તમને `https://your-app-name.onrender.com` જેવો link મળશે.
6. એ link ફોન અને desktop બંને પર ખોલો, "Notification ચાલુ કરો" દબાવો.

### ⚠️ Free plan ની મર્યાદા
Render નો free plan 15 મિનિટ inactive રહે તો server ને "ઊંઘાડી" દે છે —
તો cron (દર મિનિટે check કરવાનું) અટકી જાય અને reminder સમયસર ન મળે.
Reliable ("ચોક્કસ સમયે જ") reminders માટે:
- Render નો **Starter paid plan** (~$7/મહિનો) લો — 24×7 ચાલુ રહે, અથવા
- **Railway.app** કે **Fly.io** જેવી બીજી service વાપરો (દરેકનું free/cheap tier અલગ-અલગ સમયે બદલાય છે, deploy કરતા પહેલા current pricing check કરી લેજો), અથવા
- Free plan રાખવો હોય તો [UptimeRobot](https://uptimerobot.com) (free) સેટ કરી દર 5 મિનિટે તમારી app ને ping કરાવો, જેથી એ ઊંઘે નહીં (100% ચોકસાઈ ની ગેરંટી નથી, પણ મોટાભાગે ચાલશે).

---

## Folder શું છે

```
server.js                 → backend (API + push + cron scheduler)
scripts/generate-vapid.js → VAPID keys generate કરવાની command
public/index.html         → main page
public/style.css          → design
public/app.js             → frontend logic (add/delete reminder, push subscribe)
public/service-worker.js  → background માં push receive કરે છે
public/manifest.json      → PWA info (home screen પર install કરવા માટે)
data/                     → reminders.json અને subscriptions.json અહીં auto-save થાય છે
```

## Note
`data/` folder ની files server ના disk પર save થાય છે. જો hosting service redeploy કરે
ત્યારે disk reset થતી હોય (Render ના free/starter plan પર આવું થઈ શકે), તો reminders ડિલીટ
થઈ શકે. લાંબા ગાળે persistent database (દા.ત. Render persistent disk અથવા Postgres) વાપરવું
વધુ સારું રહેશે — જરૂર પડે તો કહેજો, હું એ પણ સેટ કરી આપીશ.
