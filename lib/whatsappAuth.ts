import { signInWithCustomToken } from "firebase/auth";
import { httpsCallable } from "firebase/functions";
import { auth, functions } from "@/lib/firebase/config";
import { currentLocale, t } from "@/lib/i18n";

/** What a verified WhatsApp code is used for (see functions/src/index.ts). */
export type OtpPurpose = "signin" | "link" | "delete";

const requestOtpFn = httpsCallable<{ phone: string; locale: string }, { ok: boolean; resendAfter: number }>(
  functions,
  "requestWhatsAppOtp",
);
const verifyOtpFn = httpsCallable<
  { phone: string; code: string; purpose: OtpPurpose },
  { token?: string; ok?: boolean }
>(functions, "verifyWhatsAppOtp");

/**
 * "+971 50 123 4567" / "00971501234567" -> "+971501234567", or null if it isn't a full
 * international number (the server checks again).
 */
export function normalizePhone(raw: string): string | null {
  let phone = raw.replace(/[\s\-().]/g, "");
  if (phone.startsWith("00")) phone = "+" + phone.slice(2);
  return /^\+[1-9]\d{7,14}$/.test(phone) ? phone : null;
}

/** Sends a 6-digit code to the number on WhatsApp. Returns seconds until a resend is allowed. */
export async function sendWhatsAppCode(phone: string) {
  const res = await requestOtpFn({ phone, locale: currentLocale() });
  return res.data.resendAfter ?? 60;
}

/** Checks the code and signs in (creating the account the first time this number is used). */
export async function signInWithWhatsApp(phone: string, code: string) {
  const res = await verifyOtpFn({ phone, code, purpose: "signin" });
  if (!res.data.token) throw new Error("No sign-in token returned");
  const cred = await signInWithCustomToken(auth, res.data.token);
  // Pick up the phone number the server just put on the account.
  await cred.user.reload();
  return cred.user;
}

/** Adds the verified number to the signed-in parent's account. */
export async function linkWhatsApp(phone: string, code: string) {
  await verifyOtpFn({ phone, code, purpose: "link" });
  await auth.currentUser?.reload();
  // New ID token, so security rules see the phone number straight away.
  await auth.currentUser?.getIdToken(true);
}

/** Deletes the signed-in parent's account, confirmed with a code sent to their WhatsApp. */
export async function deleteAccountWithWhatsApp(phone: string, code: string) {
  await verifyOtpFn({ phone, code, purpose: "delete" });
}

/** Message for an error from the WhatsApp functions, in the app's language. */
export function whatsappErrorMessage(error: any): string {
  const reason = String(error?.message ?? "");
  const known: Record<string, string> = {
    "phone-invalid": "whatsapp.err_phone",
    "resend-too-soon": "whatsapp.err_resend_soon",
    "too-many-requests": "whatsapp.err_too_many",
    "not-on-whatsapp": "whatsapp.err_not_on_whatsapp",
    "send-failed": "whatsapp.err_send_failed",
    "code-invalid": "whatsapp.err_code_invalid",
    "code-wrong": "whatsapp.err_code_wrong",
    "code-expired": "whatsapp.err_code_expired",
    "phone-in-use": "whatsapp.err_phone_in_use",
    "phone-mismatch": "whatsapp.err_phone_mismatch",
    "sign-in-required": "whatsapp.err_sign_in",
  };
  const key = Object.keys(known).find((k) => reason.includes(k));
  if (key) return t(known[key]);
  if (error?.code === "functions/not-found" || error?.code === "functions/internal") {
    return t("whatsapp.err_not_ready");
  }
  return t("whatsapp.err_generic");
}

/**
 * WhatsApp sign-in / sign-up buttons on the login and register screens.
 * Hidden for now; set to true to bring them back.
 */
export const WHATSAPP_LOGIN_ENABLED = false;
