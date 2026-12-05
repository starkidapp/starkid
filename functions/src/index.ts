/**
 * WhatsApp OTP sign-in for StarBo, sent with Meta's WhatsApp Cloud API.
 *
 *   requestWhatsAppOtp  { phone, locale? }               -> { ok, resendAfter }
 *   verifyWhatsAppOtp   { phone, code, purpose }          -> depends on purpose:
 *       "signin" -> { token }   Firebase custom token; the app calls signInWithCustomToken.
 *                               Creates the account the first time a number is used.
 *       "link"   -> { ok }      Adds the number to the signed-in parent (email accounts),
 *                               so they can log in either way and keep their data.
 *       "delete" -> { ok }      Deletes the signed-in parent's account and family data
 *                               (WhatsApp-only parents have no password to re-check).
 *
 * Codes are 6 digits, stored only as an HMAC, expire after 10 minutes and allow 5 tries.
 * Sending is rate-limited per phone number and per IP address.
 */
import { createHmac, randomInt, timingSafeEqual } from "node:crypto";
import { initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { FieldValue, getFirestore, Timestamp } from "firebase-admin/firestore";
import { defineBoolean, defineSecret, defineString } from "firebase-functions/params";
import { HttpsError, onCall, type CallableRequest } from "firebase-functions/v2/https";
import { logger } from "firebase-functions/v2";

initializeApp();
const db = getFirestore();

/* ------------------------------------------------------------------ config */

/** Permanent (System User) access token from Meta Business Settings. */
const WHATSAPP_TOKEN = defineSecret("WHATSAPP_TOKEN");
/** Secret used to hash codes and phone numbers. Any long random string. */
const OTP_PEPPER = defineSecret("OTP_PEPPER");
/** "Phone number ID" of the WhatsApp sender (WhatsApp Manager -> API Setup). */
const WHATSAPP_PHONE_NUMBER_ID = defineString("WHATSAPP_PHONE_NUMBER_ID");
/** Name of the approved AUTHENTICATION template. */
const WHATSAPP_TEMPLATE = defineString("WHATSAPP_TEMPLATE", { default: "starbo_login_code" });
/**
 * App language -> template language code, for each language the template was approved in.
 * The first entry is the fallback. e.g. "en:en_US,ar:ar,ml:ml"
 */
const WHATSAPP_TEMPLATE_LANGUAGES = defineString("WHATSAPP_TEMPLATE_LANGUAGES", { default: "en:en_US" });
/** Authentication templates with a "Copy code" button need the code passed to the button too. */
const WHATSAPP_TEMPLATE_HAS_BUTTON = defineBoolean("WHATSAPP_TEMPLATE_HAS_BUTTON", { default: true });
const GRAPH_API_VERSION = defineString("WHATSAPP_GRAPH_VERSION", { default: "v21.0" });
/**
 * Set to true once Firebase App Check is set up in the app. Strongly recommended: it stops
 * scripts from calling requestWhatsAppOtp directly to run up your WhatsApp bill.
 */
const ENFORCE_APP_CHECK = false;

const REGION = "us-central1";
const CODE_TTL_MS = 10 * 60 * 1000;
const MAX_ATTEMPTS = 5;
const RESEND_AFTER_S = 60;
const MAX_SENDS_PER_PHONE_PER_HOUR = 5;
const MAX_SENDS_PER_IP_PER_HOUR = 20;

const callableOptions = () => ({
  region: REGION,
  secrets: [WHATSAPP_TOKEN, OTP_PEPPER],
  enforceAppCheck: ENFORCE_APP_CHECK,
});

/* ----------------------------------------------------------------- helpers */

type Purpose = "signin" | "link" | "delete";

/** Accepts "+971 50-123 4567" or "00971501234567"; returns E.164 ("+971501234567"). */
function normalizePhone(raw: unknown): string {
  if (typeof raw !== "string") throw new HttpsError("invalid-argument", "phone-invalid");
  let phone = raw.replace(/[\s\-().]/g, "");
  if (phone.startsWith("00")) phone = "+" + phone.slice(2);
  if (!/^\+[1-9]\d{7,14}$/.test(phone)) throw new HttpsError("invalid-argument", "phone-invalid");
  return phone;
}

const hmac = (value: string) => createHmac("sha256", OTP_PEPPER.value()).update(value).digest("hex");
/** Firestore ids for a phone / IP without storing the raw value. */
const phoneKey = (phone: string) => hmac("phone:" + phone).slice(0, 40);
const ipKey = (ip: string) => hmac("ip:" + ip).slice(0, 40);

function templateLanguage(locale: unknown): string {
  const pairs = WHATSAPP_TEMPLATE_LANGUAGES.value()
    .split(",")
    .map((p) => p.trim().split(":"))
    .filter((p) => p.length === 2 && p[0] && p[1]);
  if (pairs.length === 0) return "en_US";
  const base = typeof locale === "string" ? locale.split("-")[0] : "";
  return (pairs.find(([app]) => app === base) ?? pairs[0])[1];
}

async function sendWhatsAppTemplate(phone: string, code: string, language: string) {
  const components: unknown[] = [{ type: "body", parameters: [{ type: "text", text: code }] }];
  if (WHATSAPP_TEMPLATE_HAS_BUTTON.value()) {
    components.push({
      type: "button",
      sub_type: "url",
      index: "0",
      parameters: [{ type: "text", text: code }],
    });
  }
  const url = `https://graph.facebook.com/${GRAPH_API_VERSION.value()}/${WHATSAPP_PHONE_NUMBER_ID.value()}/messages`;
  const res = await fetch(url, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${WHATSAPP_TOKEN.value()}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      messaging_product: "whatsapp",
      recipient_type: "individual",
      to: phone.slice(1), // Cloud API wants the number without "+"
      type: "template",
      template: { name: WHATSAPP_TEMPLATE.value(), language: { code: language }, components },
    }),
  });
  if (!res.ok) {
    const body = await res.text();
    // Never log the code itself.
    logger.error("WhatsApp send failed", { status: res.status, body: body.slice(0, 500) });
    // 131026: number isn't on WhatsApp / can't receive messages.
    if (body.includes("131026")) throw new HttpsError("failed-precondition", "not-on-whatsapp");
    throw new HttpsError("unavailable", "send-failed");
  }
}

/** Sliding one-hour counter kept in a Firestore doc. Throws when the limit is reached. */
function bumpHourlyCounter(
  tx: FirebaseFirestore.Transaction,
  ref: FirebaseFirestore.DocumentReference,
  snap: FirebaseFirestore.DocumentSnapshot,
  limit: number,
) {
  const now = Date.now();
  const sends: number[] = ((snap.get("sends") as number[] | undefined) ?? []).filter(
    (at) => now - at < 60 * 60 * 1000,
  );
  if (sends.length >= limit) throw new HttpsError("resource-exhausted", "too-many-requests");
  tx.set(ref, { sends: [...sends, now], expireAt: Timestamp.fromMillis(now + 60 * 60 * 1000) });
}

/** Best effort only (a client can't be trusted to report its own IP); the per-number limit and App Check matter more. */
function callerIp(request: CallableRequest) {
  return request.rawRequest.ip || "unknown";
}

/* ---------------------------------------------------------------- functions */

export const requestWhatsAppOtp = onCall(callableOptions(), async (request) => {
  const phone = normalizePhone(request.data?.phone);
  const otpRef = db.collection("otpCodes").doc(phoneKey(phone));
  const ipRef = db.collection("otpRateLimits").doc("ip_" + ipKey(callerIp(request)));
  const phoneLimitRef = db.collection("otpRateLimits").doc("phone_" + phoneKey(phone));

  const code = randomInt(0, 1_000_000).toString().padStart(6, "0");
  const now = Date.now();

  await db.runTransaction(async (tx) => {
    const [otpSnap, ipSnap, phoneSnap] = await Promise.all([
      tx.get(otpRef),
      tx.get(ipRef),
      tx.get(phoneLimitRef),
    ]);
    const lastSentAt = otpSnap.get("sentAt") as Timestamp | undefined;
    if (lastSentAt && now - lastSentAt.toMillis() < RESEND_AFTER_S * 1000) {
      throw new HttpsError("resource-exhausted", "resend-too-soon");
    }
    bumpHourlyCounter(tx, ipRef, ipSnap, MAX_SENDS_PER_IP_PER_HOUR);
    bumpHourlyCounter(tx, phoneLimitRef, phoneSnap, MAX_SENDS_PER_PHONE_PER_HOUR);
    tx.set(otpRef, {
      codeHash: hmac(`${phone}:${code}`),
      attempts: 0,
      sentAt: Timestamp.fromMillis(now),
      expireAt: Timestamp.fromMillis(now + CODE_TTL_MS),
    });
  });

  // Local emulator only: print the code instead of messaging WhatsApp (never runs when deployed).
  if (process.env.FUNCTIONS_EMULATOR === "true") {
    logger.info(`[emulator] WhatsApp code for ${phone}: ${code}`);
    return { ok: true, resendAfter: RESEND_AFTER_S };
  }

  try {
    await sendWhatsAppTemplate(phone, code, templateLanguage(request.data?.locale));
  } catch (error) {
    // Let the parent try again straight away if the message never went out.
    await otpRef.delete().catch(() => {});
    throw error;
  }
  return { ok: true, resendAfter: RESEND_AFTER_S };
});

export const verifyWhatsAppOtp = onCall(callableOptions(), async (request) => {
  const phone = normalizePhone(request.data?.phone);
  const code = String(request.data?.code ?? "").replace(/\D/g, "");
  const purpose = (request.data?.purpose ?? "signin") as Purpose;
  if (!["signin", "link", "delete"].includes(purpose)) {
    throw new HttpsError("invalid-argument", "purpose-invalid");
  }
  if (code.length !== 6) throw new HttpsError("invalid-argument", "code-invalid");
  if (purpose !== "signin" && !request.auth) throw new HttpsError("unauthenticated", "sign-in-required");

  // Check the code; every wrong guess counts, and the code is used up on success.
  // The transaction returns a result instead of throwing, so its writes (the attempt
  // counter, or deleting a used/expired code) are committed before we report the outcome.
  const otpRef = db.collection("otpCodes").doc(phoneKey(phone));
  const outcome = await db.runTransaction(async (tx) => {
    const snap = await tx.get(otpRef);
    if (!snap.exists) return "expired" as const;
    const expireAt = snap.get("expireAt") as Timestamp;
    const attempts = (snap.get("attempts") as number) ?? 0;
    if (expireAt.toMillis() < Date.now() || attempts >= MAX_ATTEMPTS) {
      tx.delete(otpRef);
      return "expired" as const;
    }
    const expected = Buffer.from(snap.get("codeHash") as string, "hex");
    const given = Buffer.from(hmac(`${phone}:${code}`), "hex");
    if (expected.length !== given.length || !timingSafeEqual(expected, given)) {
      if (attempts + 1 >= MAX_ATTEMPTS) tx.delete(otpRef);
      else tx.update(otpRef, { attempts: FieldValue.increment(1) });
      return "wrong" as const;
    }
    tx.delete(otpRef);
    return "ok" as const;
  });
  if (outcome === "expired") throw new HttpsError("not-found", "code-expired");
  if (outcome === "wrong") throw new HttpsError("permission-denied", "code-wrong");

  const auth = getAuth();
  const existing = await auth.getUserByPhoneNumber(phone).catch((error) => {
    if (error?.code === "auth/user-not-found") return null;
    throw error;
  });

  if (purpose === "signin") {
    let uid = existing?.uid;
    if (!uid) {
      uid = (await auth.createUser({ phoneNumber: phone })).uid;
      logger.info("Created WhatsApp parent account", { uid });
    }
    await db.doc(`parents/${uid}`).set(
      { phoneNumber: phone, phoneVerified: true, lastActiveAt: FieldValue.serverTimestamp() },
      { merge: true },
    );
    // The account's phoneNumber is in the ID token (phone_number), so rules can rely on it.
    return { token: await auth.createCustomToken(uid) };
  }

  const uid = request.auth!.uid;

  if (purpose === "link") {
    if (existing && existing.uid !== uid) throw new HttpsError("already-exists", "phone-in-use");
    await auth.updateUser(uid, { phoneNumber: phone });
    await db.doc(`parents/${uid}`).set({ phoneNumber: phone, phoneVerified: true }, { merge: true });
    return { ok: true };
  }

  // purpose === "delete": only the number on this account can confirm deleting it.
  if (!existing || existing.uid !== uid) throw new HttpsError("permission-denied", "phone-mismatch");
  await db.doc(`parents/${uid}`).delete();
  await auth.deleteUser(uid);
  logger.info("Deleted parent account via WhatsApp confirmation", { uid });
  return { ok: true };
});
