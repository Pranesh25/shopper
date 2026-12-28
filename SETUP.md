# Turning on online accounts

## Now: test mode (while developing)

The project is set up with a test login: type any 10-digit number, no code, no SMS. Shops are
saved in Supabase and deleted 24 to 25 hours after they are created. Anyone who types the same
number gets the same test shop, so use made-up data only.

It consists of **Allow anonymous sign-ins** (Authentication > Sign In / Providers),
[supabase/dev-mode.sql](supabase/dev-mode.sql) and `EXPO_PUBLIC_TEST_LOGIN=true` in `.env.local`.

**Before real shopkeepers join:** run [supabase/dev-mode-off.sql](supabase/dev-mode-off.sql), turn off
anonymous sign-ins, remove `EXPO_PUBLIC_TEST_LOGIN`, then set up phone login (step 3 below).

---

Until you do this, the app runs in demo mode: no login codes, and data stays on each phone.

## 1. Create the project
1. Sign up at https://supabase.com (free plan).
2. Create a **New project**. Pick the Mumbai (South Asia) region if you see it.
3. Save the database password it asks for somewhere safe. The app does not need it.

## 2. Create the tables and privacy rules
1. Open **SQL Editor** and choose **New query**.
2. Paste everything from [supabase/schema.sql](supabase/schema.sql) and press **Run**.
3. It should say it succeeded. Run it only once.
4. Do the same with [supabase/viewer.sql](supabase/viewer.sql). It lets customers find shops that
   switch on **Show my shop to customers**.
5. Then [supabase/requests.sql](supabase/requests.sql): buyers can ask nearby shops for items they do not
   list, and shops can reply with a price. Requests show inside the app, so the seller needs it open.
6. Then [supabase/orders.sql](supabase/orders.sql): buyers can send their list to a shop as an order, and
   the shop accepts it. In test mode, run the `dev_claim_requests` part of dev-mode.sql again after this.

## 3. Turn on phone login with test codes
1. Open **Authentication > Sign In / Providers > Phone** and enable it.
2. Supabase asks for an SMS provider even for test numbers. Choose **Twilio**.
   Test numbers never send a text. If it rejects made-up values, a Twilio trial account gives real ones.
3. In **Test Phone Numbers and OTPs**, add your number as `91` + 10 digits, then `=` and a code:
   `919876543210=123456`. Separate several with commas.
4. Set **Test OTPs Valid Until** to a date a few weeks away, then **Save**.

## 4. Connect the app
1. In Supabase press **Connect** (top of the page) and copy the **Project URL** and the
   **publishable key** (starts with `sb_publishable_`).
2. Paste them into the file `.env.local` in this folder:

   ```
   EXPO_PUBLIC_SUPABASE_URL=https://xxxx.supabase.co
   EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_xxxx
   ```
3. Restart the app server, then reopen Expo Go.

Never put the **secret** key (`sb_secret_`) in this folder.

## Good to know
- Shops made in demo mode do not move to the online account. Set the shop up again.
- Anyone who knows a test number and its code can open that shop. Remove test numbers before
  real shopkeepers join, and connect a real SMS provider. In India that also needs sender
  registration (DLT), and each text costs money.
- A free Supabase project pauses if nobody uses it for a while. Resume it from the dashboard.

## Checking the privacy rules
`npm run test:privacy` runs the tables on your computer and tries to read one shop from another.
