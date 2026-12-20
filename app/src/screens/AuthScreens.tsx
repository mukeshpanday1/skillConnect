import React, { useState } from 'react';
import { ImageBackground, KeyboardAvoidingView, Platform, ScrollView, Text, View, Pressable, useWindowDimensions } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../auth';
import { useNav } from '../nav';
import { colors } from '../theme';
import { Button, Card, Input, showAlert } from '../ui';
import { ApiError, api } from '../api';

const HERO_IMAGE = 'https://images.unsplash.com/photo-1521737711867-e3b97375f902?auto=format&fit=crop&w=1800&q=88';
const HERO_FEATURES: { icon: keyof typeof Ionicons.glyphMap; label: string }[] = [
  { icon: 'search', label: 'Discover local talent' },
  { icon: 'pricetag', label: 'Clear, flexible rates' },
  { icon: 'chatbubbles', label: 'Connect with confidence' },
];

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', padding: 20 }} keyboardShouldPersistTaps="handled">
        <View style={{ maxWidth: 500, width: '100%', alignSelf: 'center', backgroundColor: '#fff', borderRadius: 24, padding: 24, borderWidth: 1, borderColor: colors.border }}>
          <Text style={{ color: colors.primary, fontWeight: '900', letterSpacing: 1, marginBottom: 18 }}>SKILLCONNECT</Text>
          {children}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

export function LoginScreen() {
  const { login, continueAsGuest, guestMode } = useAuth();
  const nav = useNav();
  const { width } = useWindowDimensions();
  const wide = width >= 900;
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);

  const browseAsGuest = () => {
    continueAsGuest();
    if (guestMode) nav.navigate('Tabs');
  };

  const submit = async () => {
    setBusy(true);
    try {
      await login(email.trim(), password);
    } catch (e) {
      showAlert('Login failed', (e as ApiError).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.bg }} contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 14, paddingBottom: 32 }} keyboardShouldPersistTaps="handled">
      <View style={{ width: '100%', maxWidth: 1180, alignSelf: 'center' }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 18, minHeight: 54 }}>
          <View style={{ width: 42, height: 42, borderRadius: 14, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons name="sparkles" size={22} color="#fff" />
          </View>
          <View style={{ marginLeft: 10 }}>
            <Text style={{ fontSize: 19, fontWeight: '900', color: colors.text }}>SkillConnect</Text>
            <Text style={{ color: colors.muted, fontSize: 11 }}>Good work finds its people</Text>
          </View>
          <View style={{ flex: 1 }} />
          <Pressable onPress={browseAsGuest} style={{ flexDirection: 'row', alignItems: 'center', padding: 10 }}>
            <Text style={{ color: colors.primary, fontWeight: '700' }}>Explore as guest</Text>
            <Ionicons name="arrow-forward" size={16} color={colors.primary} style={{ marginLeft: 5 }} />
          </Pressable>
        </View>

        <View style={{ flexDirection: wide ? 'row' : 'column', alignItems: 'stretch' }}>
          <ImageBackground
            source={{ uri: HERO_IMAGE }}
            imageStyle={{ borderRadius: 26 }}
            style={{
              flex: 1,
              minHeight: wide ? 490 : 360,
              borderRadius: 26,
              overflow: 'hidden',
              justifyContent: 'space-between',
              backgroundColor: '#29314f',
              marginRight: wide ? 20 : 0,
              marginBottom: wide ? 0 : 18,
            }}
          >
            <View style={{ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: 'rgba(17, 24, 39, 0.62)' }} />
            <View style={{ padding: wide ? 38 : 26 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', borderRadius: 999, backgroundColor: 'rgba(255,255,255,.16)', paddingHorizontal: 12, paddingVertical: 7 }}>
                <Ionicons name="people" size={15} color="#fff" />
                <Text style={{ color: '#fff', fontSize: 11, fontWeight: '800', letterSpacing: 1, marginLeft: 7 }}>A MARKETPLACE BUILT ON SKILL</Text>
              </View>
              <Text style={{ color: '#fff', fontSize: wide ? 46 : 34, lineHeight: wide ? 54 : 41, fontWeight: '900', maxWidth: 600, marginTop: 26 }}>
                Find your people. Make great work happen.
              </Text>
              <Text style={{ color: 'rgba(255,255,255,.86)', fontSize: 16, lineHeight: 24, maxWidth: 500, marginTop: 14 }}>
                Meet trusted local talent, compare clear rates, and build something good together.
              </Text>
            </View>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', paddingHorizontal: wide ? 38 : 26, paddingBottom: 28 }}>
              {HERO_FEATURES.map(({ icon, label }) => (
                <View key={label} style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: 'rgba(255,255,255,.16)', borderRadius: 999, paddingHorizontal: 12, paddingVertical: 9, marginRight: 8, marginTop: 8 }}>
                  <Ionicons name={icon} size={15} color="#fff" />
                  <Text style={{ color: '#fff', fontWeight: '700', fontSize: 12, marginLeft: 6 }}>{label}</Text>
                </View>
              ))}
            </View>
          </ImageBackground>

          <Card style={{ width: wide ? 370 : '100%', alignSelf: 'stretch', padding: 24, marginBottom: 0 }}>
            <Text style={{ color: colors.primary, fontWeight: '800', fontSize: 12, letterSpacing: 1 }}>WELCOME BACK</Text>
            <Text style={{ color: colors.text, fontSize: 28, fontWeight: '900', marginTop: 8 }}>Sign in</Text>
            <Text style={{ color: colors.muted, marginTop: 5, marginBottom: 22 }}>Your next great connection starts here.</Text>
            <Input label="Email address" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" placeholder="you@example.com" />
            <Input label="Password" value={password} onChangeText={setPassword} secureTextEntry placeholder="Your password" onSubmitEditing={submit} />
            <Pressable onPress={() => nav.navigate('ForgotPassword')} style={{ alignSelf: 'flex-end', marginTop: -2, marginBottom: 18 }}>
              <Text style={{ color: colors.primary, fontWeight: '700', fontSize: 13 }}>Forgot password?</Text>
            </Pressable>
            <Button title="Log in" icon="log-in-outline" onPress={submit} loading={busy} disabled={!email || !password} />
            <View style={{ flexDirection: 'row', alignItems: 'center', marginVertical: 16 }}>
              <View style={{ flex: 1, height: 1, backgroundColor: colors.border }} />
              <Text style={{ marginHorizontal: 10, color: colors.muted, fontSize: 12 }}>OR</Text>
              <View style={{ flex: 1, height: 1, backgroundColor: colors.border }} />
            </View>
            <Button title="Continue as guest" icon="compass-outline" variant="outline" onPress={browseAsGuest} />
            <Pressable onPress={() => nav.navigate('Register')} style={{ marginTop: 18, alignItems: 'center' }}>
              <Text style={{ color: colors.muted }}>
                New to SkillConnect? <Text style={{ color: colors.primary, fontWeight: '800' }}>Create an account</Text>
              </Text>
            </Pressable>
          </Card>
        </View>

        <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', marginTop: 24 }}>
          {['Home services', 'Creative work', 'Technology', 'Wellness & care'].map((label) => (
            <View key={label} style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: '#fff', borderColor: colors.border, borderWidth: 1, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 9, margin: 4 }}>
              <Ionicons name="checkmark-circle" size={15} color={colors.success} />
              <Text style={{ color: colors.text, fontSize: 12, fontWeight: '700', marginLeft: 6 }}>{label}</Text>
            </View>
          ))}
        </View>
      </View>
    </ScrollView>
  );
}

export function ForgotPasswordScreen() {
  const nav = useNav();
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [sent, setSent] = useState(false);
  const [devCode, setDevCode] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const send = async () => {
    setBusy(true);
    try {
      const r = await api.post<{ devCode?: string }>('/auth/forgot', { email: email.trim() });
      setDevCode(r.devCode ?? null);
      setSent(true);
    } catch (e) {
      showAlert('Could not send code', (e as ApiError).message);
    } finally {
      setBusy(false);
    }
  };

  const reset = async () => {
    setBusy(true);
    try {
      await api.post('/auth/reset', { email: email.trim(), code: code.trim(), password });
      showAlert('Password changed', 'You can now log in with your new password.');
      nav.navigate('Login');
    } catch (e) {
      showAlert('Could not reset', (e as ApiError).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Shell>
      <Text style={{ color: colors.muted, marginBottom: 14 }}>Enter your account email. We will send a 6-digit code to reset your password.</Text>
      <Input label="Email" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" editable={!sent} />
      {!sent ? (
        <Button title="Send code" onPress={send} loading={busy} disabled={!email} />
      ) : (
        <>
          <Text style={{ color: colors.success, marginBottom: 10 }}>If the email is registered, a code is on its way (valid 15 minutes).</Text>
          {devCode ? <Text style={{ color: colors.muted, marginBottom: 10 }}>Test mode (no email service configured) - your code: {devCode}</Text> : null}
          <Input label="6-digit code" value={code} onChangeText={(v) => setCode(v.replace(/\D/g, '').slice(0, 6))} keyboardType="number-pad" maxLength={6} />
          <Input label="New password (min 8 characters)" value={password} onChangeText={setPassword} secureTextEntry />
          <Button title="Change password" onPress={reset} loading={busy} disabled={code.length !== 6 || password.length < 8} />
          <Pressable onPress={send} style={{ marginTop: 14, alignItems: 'center' }}>
            <Text style={{ color: colors.primary, fontWeight: '600' }}>Send the code again</Text>
          </Pressable>
        </>
      )}
    </Shell>
  );
}

export function RegisterScreen() {
  const { register } = useAuth();
  const [form, setForm] = useState({ name: '', email: '', phone: '', city: '', password: '' });
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof form) => (v: string) => setForm((f) => ({ ...f, [k]: v }));

  const submit = async () => {
    setBusy(true);
    try {
      await register({ ...form, email: form.email.trim() });
    } catch (e) {
      showAlert('Could not sign up', (e as ApiError).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Shell>
      <Input label="Full name" value={form.name} onChangeText={set('name')} placeholder="Your name" />
      <Input label="Email" value={form.email} onChangeText={set('email')} autoCapitalize="none" keyboardType="email-address" placeholder="you@example.com" />
      <Input label="Phone (shared only with people you work with)" value={form.phone} onChangeText={set('phone')} keyboardType="phone-pad" placeholder="+91 98765 43210" />
      <Input label="City" value={form.city} onChangeText={set('city')} placeholder="e.g. Delhi" />
      <Input label="Password (min 8 characters)" value={form.password} onChangeText={set('password')} secureTextEntry />
      <Button title="Create account" onPress={submit} loading={busy} disabled={!form.name || !form.email || form.password.length < 8} />
    </Shell>
  );
}
