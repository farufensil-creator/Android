# Nearby — Video/Audio Call App

Ek real calling app jo do phones ke beech kaam karta hai, chahe wo alag-alag
WiFi/mobile network pe hi kyu na ho. Isme koi paid server nahi lagta —
sirf free Firebase (signaling ke liye) aur free STUN/TURN (connection
ke liye) use hota hai.

Total time: ~15 minutes. Koi coding karne ki zaroorat nahi, bas copy-paste.

---

## Step 1 — GitHub account aur repository banao

1. https://github.com par jaake free account banao (agar pehle se nahi hai).
2. Top-right "+" icon → **New repository**.
3. Naam do jaise `my-call-app` → **Public** rakho → **Create repository**.

---

## Step 2 — Firebase project banao (free signaling ke liye)

Yeh sirf call setup karne ke liye chota sa message-passing hai — audio/video
seedha dono phones ke beech jaata hai, Firebase se nahi guzarta.

1. https://console.firebase.google.com par jaao, Google account se login karo.
2. **Add project** → koi bhi naam do (jaise `my-call-app`) → continue → Google
   Analytics ko **disable** kar sakte ho (zaroori nahi) → **Create project**.
3. Left sidebar mein **Build → Realtime Database** click karo.
4. **Create Database** → koi bhi region choose karo → **Start in test mode** →
   **Enable**.
   - Note: test mode rules 30 din baad expire ho jaate hain. Tab tumhe
     Firebase console mein jaake rules dobara "true" set karni hongi
     (Realtime Database → Rules tab).
5. Ab left sidebar mein gear icon (⚙️) → **Project settings**.
6. Neeche scroll karo "Your apps" section tak → **`</>`** (Web) icon click
   karo.
7. App ka naam do (jaise `web`) → **Register app**.
8. Firebase ab tumhe ek code dikhayega jisme `firebaseConfig = {...}` hoga.
   Yeh poora object copy kar lo.

---

## Step 3 — Config paste karo

1. Is zip mein `firebase-config.js` file kholo.
2. Andar jo `firebaseConfig = { ... }` likha hai, use apne copied wale se
   replace kar do.
3. File save karo.

---

## Step 4 — Files GitHub pe upload karo

1. Apne GitHub repository page pe jaao.
2. **Add file → Upload files** click karo.
3. Is zip ki saari files (`index.html`, `style.css`, `app.js`,
   `firebase-config.js`) drag-drop karo (README.md optional hai, wo bhi
   upload kar sakte ho).
4. Neeche **Commit changes** click karo.

---

## Step 5 — GitHub Pages on karo

1. Repository ke top mein **Settings** tab click karo.
2. Left sidebar mein **Pages** click karo.
3. "Branch" ke neeche `main` select karo, folder `/ (root)` rakho → **Save**.
4. ~1 minute wait karo. Page refresh karo — ek link milega jaisa:
   `https://your-username.github.io/my-call-app/`

Yehi link tumhara real, live app hai — HTTPS ke saath (camera/mic ke liye
zaroori hai), aur duniya mein kahin se bhi khul sakta hai.

---

## Use kaise karein

1. Dono phone pe wahi GitHub Pages link kholo.
2. Har phone apna "Your ID" dikhayega (4 letters, jaise `AB42`). Chaho to
   "Change" dabaake koi aasan ID rakh lo.
3. Ek phone pe dusre wale ki ID dial-box mein daalo, **Audio call** ya
   **Video call** dabao.
4. Dusre phone pe call automatically connect ho jayegi — accept/decline
   nahi karna padega.

Camera/mic permission dono phone pe allow karni hogi jab pehli baar mangi
jaaye.

---

## Yeh har network pe kyu kaam karega

- Pehle wale version mein sirf STUN tha, jo sirf simple/open networks pe
  kaam karta hai.
- Ab isme STUN + **TURN** dono hain (OpenRelay ke free public servers) —
  TURN un networks pe bhi connection bana deta hai jaha direct connection
  possible nahi hota (strict routers, corporate WiFi, kuch mobile
  networks).
- Yeh free TURN servers sabke liye shared hain, isliye kabhi-kabhi busy ya
  thoda slow ho sakte hain. Agar reliability important hai (jaise roz-roz
  use), free tier TURN provider se apni khud ki keys le lo:
  - https://www.metered.ca/tools/openrelay/ (free tier available)
  - https://www.twilio.com/docs/stun-turn
  - https://xirsys.com
  Jo credentials milein, unhe `app.js` ke `ICE_SERVERS` array mein daal
  dena, OpenRelay wali line ki jagah.

---

## Troubleshooting

- **"⚠️ Edit firebase-config.js first" dikh raha hai** → Step 3 dobara karo,
  file save karke GitHub pe re-upload karo.
- **Call connect nahi ho rahi** → dono phone pe camera/mic permission check
  karo, aur GitHub Pages link `https://` se shuru ho raha hai yeh confirm
  karo (http se camera access block ho jaata hai).
- **ID match nahi ho raha** → ID case-sensitive nahi hai (app khud
  UPPERCASE kar deta hai), lekin exact letters/numbers match hone chahiye.
