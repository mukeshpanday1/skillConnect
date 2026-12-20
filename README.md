# SkillConnect

Instagram-style skill marketplace: people list skills with hourly/daily/monthly/yearly prices, post work photos, set an availability status, and get hired. Runs on **iOS, Android and Web** from one codebase.

```
backend/   Node.js + Express + Excel workbook storage, Socket.IO, Razorpay, Stripe, Cloudinary
app/       Expo (React Native + React Native Web) - iOS, Android and website
```

The backend stores records in `backend/data/skillconnect.xlsx` by default and uploaded images in `backend/data/media/`. The workbook is created automatically; no database server or MongoDB connection is used. Excel storage is intended for a single local backend process, not concurrent or high-traffic production use. Back up the workbook and stop the backend before editing it in Excel. Existing MongoDB data is not automatically imported.

## Features

| Area | What it does |
| --- | --- |
| Profiles | Photo, bio, city, "member since", jobs done, rating + reviews, work photo grid (portfolio posts) |
| Skills | Any skill (Driver, Carpenter, Doctor, Software Engineer...) with hourly/daily/monthly/yearly price and currency |
| Availability | Available (green), Unavailable (red), Do not disturb (dark red), Be right back (amber), Away (yellow), Offline (grey) + a note like "Today 5-9 PM". Only Available/BRB/Away can be hired |
| Search | By skill, name or city (e.g. `driver delhi`), "Near me" (GPS radius), "Available now". Ranked by rating (Bayesian average, so 1 review does not beat 100 reviews), then review count |
| Hire flow | Pick skill -> pick price -> quantity -> work location -> pay |
| Payments | Razorpay (UPI QR, debit/credit cards, netbanking, wallets) for INR, Stripe for international cards. Server verifies every payment (signature + webhook) |
| After payment | Both people get a notification (in-app + push). Hired person gets the client's location with Google Maps navigation and a Call button; client can call too |
| OTP | Client sees a start OTP; hired person enters it on arrival -> timer starts. Finish OTP works the same -> booking completed |
| Reviews | Client rates 1-5 and writes a review after completion |
| Messaging | Realtime 1:1 chat (Socket.IO), phone calls via the phone dialer |
| Cancel | Either side can cancel before work starts; payment is refunded automatically |

Phone numbers are private: they are only returned to the two people in an active (confirmed / in progress) booking.

### Trust, money and support features

| Area | How it works |
| --- | --- |
| Email / phone verification | 6-digit codes (15 min, 5 attempts). Email via any SMTP (`SMTP_*`), SMS via Twilio (`TWILIO_*`). When SMTP is configured, unverified users cannot hire. Without providers, development responses show the code (`devCode`) |
| Forgot password | Login -> "Forgot password?" -> code by email -> new password. Never reveals whether an email exists |
| Wallet + withdrawals | Earnings are credited when a job completes and become withdrawable after `PAYOUT_HOLD_HOURS` (default 24h) or once a complaint is settled. Withdrawal needs verified KYC and a bank/UPI whose holder name matches the KYC name. Bank/ID numbers are AES-256-GCM encrypted at rest |
| KYC | User uploads ID photo (+ optional selfie). Images are private (never on the public media URL); admins view them through 15-minute signed links |
| Payouts | An admin sends the money from the business bank/UPI, then records the UTR in the Admin panel (Payouts) -> user is notified. Automatic payouts would need RazorpayX/Stripe Connect activation on your business account |
| In-app calling | Voice calls (WebRTC, peer-to-peer; signalling over Socket.IO) between the two people in an active booking. Works in the browser and in iOS/Android **development/production builds**. Expo Go cannot load WebRTC, so there the "Phone" button (dialer) is used. Add a TURN server in `ICE_SERVERS` for users behind strict NATs |
| Live location | The hired person's app shares position every ~10 s while the booking is active (app open); the client sees a map, distance and last-updated time |
| Rate the client | After completion the hired person can rate the client; shown on the client's profile and on future booking requests |
| Complaints / disputes | "Report a problem" on a booking (holds the provider's earnings) or "Report this user" on a profile. Both sides can reply in a thread; an admin decides: full refund, partial refund, release to provider, or dismiss. Refunds go back through Razorpay/Stripe and the provider's earnings are adjusted |
| Admin panel | Profile -> Admin panel (admins only): dashboard, complaints, KYC review, payouts, users (ban/unban) |

Make someone an admin: set `ADMIN_EMAIL` (already `skillconnectuniverse@gmail.com` in `render.yaml`). That person signs up in the app with that email and verifies the emailed code - the account becomes admin automatically. Or, from the `backend` directory:

```bash
npm run make-admin -- you@example.com
```

## Run locally

### 1. Backend

```bash
cd backend
cp .env.example .env        # then edit values
npm install
npm run seed                # optional demo providers (password: Password123)
npm run dev                 # http://localhost:4000
```

The backend creates the Excel workbook on first start. To change its location, set `EXCEL_FILE` in `backend/.env`; set `MEDIA_DIR` to change where uploaded image files are stored.

With `ALLOW_DEMO_PAYMENTS=true` (development only) a "Demo payment" button appears so you can test the whole flow without gateway keys.

### 2. App (iOS / Android / Web)

```bash
cd app
npm install
npm run web                 # website
npm run start               # then scan the QR with Expo Go (iOS/Android)
```

The app finds the backend automatically in development (same machine IP, port 4000). For a real phone set `PUBLIC_URL` in `backend/.env` to your computer's LAN IP, e.g. `http://192.168.1.10:4000`, so the payment page opens on the phone.
For production set `EXPO_PUBLIC_API_URL=https://api.yourdomain.com` when building.

## Hosting note

The workbook and uploaded files are local files. Hosts with ephemeral filesystems can erase them on restart or redeploy; multiple service instances can overwrite each other's workbook. Use this Excel-backed version for local/single-server use only, and do not deploy it for real payments or sensitive user data without durable storage and a concurrency-safe database.

For a Render demo, the Blueprint builds the web app, copies it into `backend/public`, and seeds sample providers and showcase posts before starting the API. For a manually configured service, use `backend` as the root directory, the Blueprint's build command, and `npm run seed && npm start` as the start command. Visitors can choose **Explore as guest** to browse profiles, rates, reviews and work photos without an account; messaging and hiring require sign-in. The landing and showcase photos load from Unsplash and require an internet connection. To try member features, sign in with `demo1@skillconnect.test` and `Password123`; `demo2@skillconnect.test` through `demo7@skillconnect.test` use the same password. These are public demo-only accounts. The free instance may lose its workbook, but the startup command seeds the sample data again when it starts.

## Notes and next steps

- Platform fee is `PLATFORM_FEE_PERCENT` (default 10%) and is recorded on every booking (`platformFeeMinor`, `providerEarningMinor`).
- Live location only updates while the hired person's app is open in the foreground (background tracking needs a custom native build).
- Web "address to map" fallback uses OpenStreetMap Nominatim (fair-use); use Google Geocoding for production traffic.
- Razorpay is offered for INR only; other currencies go through Stripe.
