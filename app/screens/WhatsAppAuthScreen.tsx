import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { Alert, View } from "react-native";
import { AppText, Button, TextField } from "@/components/ui";
import { spacing } from "@/constants/theme";
import {
  linkWhatsApp,
  normalizePhone,
  sendWhatsAppCode,
  signInWithWhatsApp,
  whatsappErrorMessage,
} from "@/lib/whatsappAuth";
import AuthScreen from "../components/AuthScreen";
import { useLocale } from "../context/LocaleContext";
import { useLoading } from "../context/LoadingContext";
import { useToast } from "../context/ToastContext";
import { alertNetworkError, checkInternet, isNetworkError } from "../utils/netUtils";

/**
 * WhatsApp one-time-code screen.
 *   /screens/WhatsAppAuthScreen               sign in or sign up with WhatsApp
 *   /screens/WhatsAppAuthScreen?purpose=link  add a WhatsApp number to the signed-in account
 */
export default function WhatsAppAuthScreen() {
  const { t } = useLocale();
  const router = useRouter();
  const { purpose: purposeParam } = useLocalSearchParams<{ purpose?: string }>();
  const purpose = purposeParam === "link" ? "link" : "signin";
  const { showLoading, hideLoading } = useLoading();
  const { showToast } = useToast();

  const [phoneInput, setPhoneInput] = useState("");
  const [phone, setPhone] = useState<string | null>(null); // set once a code was sent
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [resendIn, setResendIn] = useState(0);
  const verifying = useRef(false);

  useEffect(() => {
    if (resendIn <= 0) return;
    const timer = setTimeout(() => setResendIn((s) => s - 1), 1000);
    return () => clearTimeout(timer);
  }, [resendIn]);

  function showError(error: any) {
    if (isNetworkError(error)) {
      alertNetworkError();
      return;
    }
    Alert.alert(t("whatsapp.error_title"), whatsappErrorMessage(error));
  }

  async function sendCode(target: string) {
    if (!(await checkInternet())) return;
    setBusy(true);
    showLoading();
    try {
      const wait = await sendWhatsAppCode(target);
      setPhone(target);
      setCode("");
      setResendIn(wait);
      showToast(t("whatsapp.code_sent", { phone: target }));
    } catch (error) {
      console.warn("WhatsApp code send failed", error);
      showError(error);
    } finally {
      setBusy(false);
      hideLoading();
    }
  }

  function submitPhone() {
    const normalized = normalizePhone(phoneInput);
    if (!normalized) {
      Alert.alert(t("whatsapp.error_title"), t("whatsapp.err_phone"));
      return;
    }
    sendCode(normalized);
  }

  async function verify(value: string) {
    if (!phone || value.length !== 6 || verifying.current) return;
    if (!(await checkInternet())) return;
    verifying.current = true;
    setBusy(true);
    showLoading();
    try {
      if (purpose === "link") {
        await linkWhatsApp(phone, value);
        showToast(t("whatsapp.linked", { phone }));
        router.back();
      } else {
        await signInWithWhatsApp(phone, value);
        router.replace("/(tabs)");
      }
    } catch (error) {
      console.warn("WhatsApp code check failed", error);
      setCode("");
      showError(error);
    } finally {
      verifying.current = false;
      setBusy(false);
      hideLoading();
    }
  }

  const title = purpose === "link" ? t("whatsapp.link_title") : t("whatsapp.title");

  if (!phone) {
    return (
      <AuthScreen
        title={title}
        subtitle={t("whatsapp.phone_subtitle")}
        footer={
          <Button
            title={purpose === "link" ? t("whatsapp.cancel") : t("whatsapp.use_email")}
            variant="ghost"
            size="sm"
            haptic={false}
            onPress={() => router.back()}
          />
        }
      >
        <TextField
          label={t("whatsapp.phone_label")}
          placeholder="+971 50 123 4567"
          value={phoneInput}
          onChangeText={(v) => setPhoneInput(v.replace(/[^\d+\s\-()]/g, ""))}
          keyboardType="phone-pad"
          autoComplete="tel"
          textContentType="telephoneNumber"
          leftIcon="logo-whatsapp"
          returnKeyType="send"
          onSubmitEditing={submitPhone}
          autoFocus
        />
        <AppText variant="caption" color="textMuted">
          {t("whatsapp.phone_hint")}
        </AppText>
        <Button
          title={t("whatsapp.send_code")}
          onPress={submitPhone}
          loading={busy}
          fullWidth
          playful
          leftIcon="logo-whatsapp"
          style={{ marginTop: spacing.xs }}
        />
      </AuthScreen>
    );
  }

  return (
    <AuthScreen
      title={t("whatsapp.code_title")}
      subtitle={t("whatsapp.code_subtitle", { phone })}
      footer={
        <View style={{ gap: spacing.sm, alignItems: "center" }}>
          <Button
            title={
              resendIn > 0 ? t("whatsapp.resend_in", { seconds: resendIn }) : t("whatsapp.resend")
            }
            variant="subtle"
            size="sm"
            disabled={resendIn > 0 || busy}
            onPress={() => sendCode(phone)}
          />
          <Button
            title={t("whatsapp.change_number")}
            variant="ghost"
            size="sm"
            haptic={false}
            onPress={() => {
              setPhone(null);
              setCode("");
            }}
          />
        </View>
      }
    >
      <TextField
        label={t("whatsapp.code_label")}
        placeholder="123456"
        value={code}
        onChangeText={(v) => {
          const digits = v.replace(/\D/g, "").slice(0, 6);
          setCode(digits);
          if (digits.length === 6) verify(digits);
        }}
        keyboardType="number-pad"
        autoComplete="one-time-code"
        textContentType="oneTimeCode"
        maxLength={6}
        leftIcon="key-outline"
        autoFocus
      />
      <Button
        title={purpose === "link" ? t("whatsapp.verify_link") : t("whatsapp.verify")}
        onPress={() => verify(code)}
        loading={busy}
        disabled={code.length !== 6}
        fullWidth
        playful
        style={{ marginTop: spacing.xs }}
      />
    </AuthScreen>
  );
}
