// Regression tests for the three risks in docs/security-risk/README.md.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import {
  clearSessionToken, getSessionToken, loadSessionToken, saveSessionToken, setTokenStores, type TokenStore,
} from '../src/features/auth/data/sessionToken';
import { Logger, LOG_STORAGE_KEY, maskEmails, redact, type LogStorage } from '../src/shared/services/logger';

// ---- Risk 1: device permission (microphone) ----
test('risiko 1: izin mikrofon tidak diminta dan diblokir di manifest Android', () => {
  const { expo } = JSON.parse(readFileSync(new URL('../app.json', import.meta.url), 'utf8'));
  assert.ok(!(expo.android.permissions ?? []).includes('android.permission.RECORD_AUDIO'));
  assert.ok(expo.android.blockedPermissions.includes('android.permission.RECORD_AUDIO'));
  const picker = expo.plugins.find((p: unknown) => Array.isArray(p) && p[0] === 'expo-image-picker');
  assert.equal(picker[1].microphonePermission, false);
  assert.equal(expo.android.allowBackup, false);
});

// ---- Risk 2: sensitive storage (session token) ----
function memory(): TokenStore & { value: string | null } {
  const s = { value: null as string | null, get: async () => s.value, set: async (v: string) => { s.value = v; }, remove: async () => { s.value = null; } };
  return s;
}

test('risiko 2: token sesi ditulis ke secure store, bukan AsyncStorage', async () => {
  const secure = memory(); const legacy = memory();
  setTokenStores({ store: secure, legacy });
  try {
    await saveSessionToken('tok-1');
    assert.equal(secure.value, 'tok-1');
    assert.equal(legacy.value, null);
    assert.equal(await loadSessionToken(), 'tok-1');
    await clearSessionToken();
    assert.equal(secure.value, null);
    assert.equal(getSessionToken(), null);
  } finally { setTokenStores(null); }
});

test('risiko 2: token lama di AsyncStorage dipindah ke secure store lalu dihapus', async () => {
  const secure = memory(); const legacy = memory();
  legacy.value = 'tok-lama';
  setTokenStores({ store: secure, legacy });
  try {
    assert.equal(await loadSessionToken(), 'tok-lama'); // user stays signed in after the update
    assert.equal(secure.value, 'tok-lama');
    assert.equal(legacy.value, null); // plain-text copy is gone
  } finally { setTokenStores(null); }
});

// ---- Risk 3: logs (email of the resident) ----
test('risiko 3: email disamarkan di data, pesan, error, dan log yang diekspor', async () => {
  assert.equal(maskEmails('penghuni@laundryalert.test'), 'pe***@laundryalert.test');
  assert.deepEqual(redact({ email: 'penghuni@laundryalert.test' }), { email: 'pe***@laundryalert.test' });

  const data: Record<string, string> = {};
  const storage: LogStorage = { getItem: async (k) => data[k] ?? null, setItem: async (k, v) => { data[k] = v; } };
  const log = new Logger({ clock: () => new Date('2026-12-04T00:00:00Z') });
  await log.hydrate(storage);
  log.info('auth', 'Masuk berhasil', { email: 'penghuni@laundryalert.test' });
  log.warn('auth', 'Registrasi gagal untuk budi.santoso@kampus.ac.id', { error: new Error('Email budi.santoso@kampus.ac.id sudah terdaftar') });
  await log.flush();

  for (const text of [data[LOG_STORAGE_KEY], log.exportText()]) {
    assert.ok(!text.includes('penghuni@'), text);
    assert.ok(!text.includes('budi.santoso@'), text);
    assert.ok(text.includes('pe***@laundryalert.test'));
    assert.ok(text.includes('bu***@kampus.ac.id'));
  }
});
