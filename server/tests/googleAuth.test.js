import 'dotenv/config';
import crypto from 'node:crypto';
import http from 'node:http';
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import mongoose from 'mongoose';
import { createApp } from '../src/app.js';
import { User } from '../src/models/User.js';
import {
  clearGoogleCertsCache,
  verifyGoogleAccessToken,
  verifyGoogleIdToken,
} from '../src/services/googleAuthService.js';

function getTestMongoUri() {
  const baseUri = process.env.MONGO_URI;
  if (!baseUri) {
    throw new Error('MONGO_URI is required for integration tests');
  }
  const url = new URL(baseUri);
  url.pathname = '/he_thong_thi_google_auth_test';
  return url.toString();
}

function signMockRs256Jwt({ header, payload, privateKey }) {
  const encode = (obj) => Buffer.from(JSON.stringify(obj), 'utf8').toString('base64url');
  const head = encode(header);
  const body = encode(payload);
  const sig = crypto.sign('RSA-SHA256', Buffer.from(`${head}.${body}`, 'utf8'), privateKey);
  return `${head}.${body}.${sig.toString('base64url')}`;
}

async function apiFetch(baseUrl, path, { method = 'GET', token, body } = {}) {
  const headers = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body !== undefined) headers['Content-Type'] = 'application/json';

  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    json = null;
  }
  return { status: res.status, json, text };
}

describe('verifyGoogleIdToken (RS256 & claims security)', () => {
  const { privateKey, publicKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
  const publicJwk = { ...publicKey.export({ format: 'jwk' }), kid: 'google-key-1', alg: 'RS256', use: 'sig' };
  const clientId = '123456-abcdef.apps.googleusercontent.com';
  const mockFetch = async () => ({
    ok: true,
    headers: { get: () => 'max-age=300' },
    json: async () => ({ keys: [publicJwk] }),
  });

  before(() => {
    clearGoogleCertsCache();
  });

  it('verifies valid RS256 Google token and discards Google display name', async () => {
    const now = Math.floor(Date.now() / 1000);
    const token = signMockRs256Jwt({
      header: { alg: 'RS256', kid: 'google-key-1', typ: 'JWT' },
      payload: {
        iss: 'https://accounts.google.com',
        aud: clientId,
        sub: 'google-sub-001',
        email: 'HocSinh.Google@Gmail.com',
        email_verified: true,
        name: 'Nick Name Google Ao',
        exp: now + 600,
      },
      privateKey,
    });

    const verified = await verifyGoogleIdToken(token, {
      expectedClientId: clientId,
      fetchImpl: mockFetch,
      nowSeconds: now,
    });
    assert.deepEqual(verified, {
      sub: 'google-sub-001',
      email: 'hocsinh.google@gmail.com',
    });
    assert.equal(Object.hasOwn(verified, 'name'), false);
  });

  it('rejects missing config, wrong audience, expired token, unverified email, and bad signature', async () => {
    const now = Math.floor(Date.now() / 1000);
    const basePayload = {
      iss: 'https://accounts.google.com',
      aud: clientId,
      sub: 'google-sub-002',
      email: 'student@gmail.com',
      email_verified: true,
      exp: now + 600,
    };

    const validJwt = signMockRs256Jwt({
      header: { alg: 'RS256', kid: 'google-key-1' },
      payload: basePayload,
      privateKey,
    });

    await assert.rejects(
      () => verifyGoogleIdToken(validJwt, { expectedClientId: '', fetchImpl: mockFetch }),
      (err) => err.statusCode === 503 && err.code === 'GOOGLE_AUTH_UNCONFIGURED'
    );

    await assert.rejects(
      () =>
        verifyGoogleIdToken(
          signMockRs256Jwt({
            header: { alg: 'RS256', kid: 'google-key-1' },
            payload: { ...basePayload, aud: 'other-client-id' },
            privateKey,
          }),
          { expectedClientId: clientId, fetchImpl: mockFetch, nowSeconds: now }
        ),
      (err) => err.statusCode === 401
    );

    await assert.rejects(
      () =>
        verifyGoogleIdToken(
          signMockRs256Jwt({
            header: { alg: 'RS256', kid: 'google-key-1' },
            payload: { ...basePayload, exp: now - 10 },
            privateKey,
          }),
          { expectedClientId: clientId, fetchImpl: mockFetch, nowSeconds: now }
        ),
      (err) => err.statusCode === 401
    );

    await assert.rejects(
      () =>
        verifyGoogleIdToken(
          signMockRs256Jwt({
            header: { alg: 'RS256', kid: 'google-key-1' },
            payload: { ...basePayload, email_verified: false },
            privateKey,
          }),
          { expectedClientId: clientId, fetchImpl: mockFetch, nowSeconds: now }
        ),
      (err) => err.statusCode === 401
    );

    const parts = validJwt.split('.');
    const tampered = `${parts[0]}.${parts[1]}.${parts[2].slice(0, -4)}AAAA`;
    await assert.rejects(
      () =>
        verifyGoogleIdToken(tampered, {
          expectedClientId: clientId,
          fetchImpl: mockFetch,
          nowSeconds: now,
        }),
      (err) => err.statusCode === 401
    );
  });

  it('verifies Google access_token via tokeninfo against expectedClientId', async () => {
    const tokenInfoFetch = async (url) => {
      if (url.includes('good-token')) {
        return {
          ok: true,
          json: async () => ({
            aud: clientId,
            sub: 'sub-oauth-access-1',
            email: 'AccessUser@Gmail.com',
            email_verified: 'true',
            expires_in: '3500',
          }),
        };
      }
      return {
        ok: true,
        json: async () => ({
          aud: 'wrong-client-id',
          sub: 'sub-bad',
          email: 'bad@gmail.com',
          email_verified: 'true',
          expires_in: '3500',
        }),
      };
    };

    const verified = await verifyGoogleAccessToken('good-token', {
      expectedClientId: clientId,
      fetchImpl: tokenInfoFetch,
    });
    assert.deepEqual(verified, {
      sub: 'sub-oauth-access-1',
      email: 'accessuser@gmail.com',
    });

    await assert.rejects(
      () =>
        verifyGoogleAccessToken('wrong-aud-token', {
          expectedClientId: clientId,
          fetchImpl: tokenInfoFetch,
        }),
      (err) => err.statusCode === 401
    );
  });
});

describe('Google Auth Onboarding Integration Tests (Real Atlas Test DB)', () => {
  let server;
  let baseUrl;
  let onboardingToken;
  let googleUserToken;

  const mockVerifier = async (credential) => {
    if (credential === 'cred-new-student') {
      return { sub: 'sub-new-student-1', email: 'hs.google.new@thpt.test.vn' };
    }
    if (credential === 'cred-existing-local') {
      return { sub: 'sub-existing-local-1', email: 'local.existing@thpt.test.vn' };
    }
    throw new Error('Bad credential');
  };

  before(async () => {
    process.env.BCRYPT_ROUNDS = '6';
    process.env.DISABLE_RATE_LIMIT = 'true';
    mongoose.set('strictQuery', true);
    await mongoose.connect(getTestMongoUri());
    await User.syncIndexes();
    await User.deleteMany({});

    const app = createApp({ verifyGoogleCredential: mockVerifier });
    server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    baseUrl = `http://127.0.0.1:${server.address().port}/api`;
  });

  after(async () => {
    await User.deleteMany({});
    await mongoose.disconnect();
    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
  });

  it('requires new Google user to enter Họ tên, Lớp, Trường instead of auto-saving Google name', async () => {
    const startRes = await apiFetch(baseUrl, '/auth/google', {
      method: 'POST',
      body: { credential: 'cred-new-student' },
    });
    assert.equal(startRes.status, 200);
    assert.equal(startRes.json.requiresProfileCompletion, true);
    assert.equal(startRes.json.email, 'hs.google.new@thpt.test.vn');
    assert.ok(startRes.json.onboardingToken);
    assert.equal(startRes.json.fullName, undefined);
    onboardingToken = startRes.json.onboardingToken;

    // Account is NOT saved in DB until user completes fullName, className, school
    const dbUserBefore = await User.findOne({ email: 'hs.google.new@thpt.test.vn' });
    assert.equal(dbUserBefore, null);

    // Reject incomplete form submissions
    const missingClass = await apiFetch(baseUrl, '/auth/google/complete', {
      method: 'POST',
      body: {
        onboardingToken,
        role: 'student',
        fullName: 'Trần Minh Khôi',
        className: '',
        school: 'THPT Chu Văn An',
      },
    });
    assert.equal(missingClass.status, 400);

    const missingSchool = await apiFetch(baseUrl, '/auth/google/complete', {
      method: 'POST',
      body: {
        onboardingToken,
        role: 'student',
        fullName: 'Trần Minh Khôi',
        className: '12A1',
        school: '',
      },
    });
    assert.equal(missingSchool.status, 400);

    // Complete profile properly
    const completeRes = await apiFetch(baseUrl, '/auth/google/complete', {
      method: 'POST',
      body: {
        onboardingToken,
        role: 'student',
        fullName: 'Trần Minh Khôi',
        className: '12A1',
        school: 'THPT Chu Văn An',
      },
    });
    assert.equal(completeRes.status, 201);
    assert.ok(completeRes.json.token);
    assert.equal(completeRes.json.user.fullName, 'Trần Minh Khôi');
    assert.equal(completeRes.json.user.className, '12A1');
    assert.equal(completeRes.json.user.school, 'THPT Chu Văn An');
    assert.equal(completeRes.json.user.authProvider, 'google');
    assert.equal(completeRes.json.user.hasPassword, false);
    assert.equal(Object.hasOwn(completeRes.json.user, 'googleId'), false);
    assert.equal(Object.hasOwn(completeRes.json.user, 'passwordHash'), false);
    googleUserToken = completeRes.json.token;
  });

  it('logs returning Google user straight in and supports optional password setup cleanly', async () => {
    const loginAgain = await apiFetch(baseUrl, '/auth/google', {
      method: 'POST',
      body: { credential: 'cred-new-student' },
    });
    assert.equal(loginAgain.status, 200);
    assert.equal(loginAgain.json.requiresProfileCompletion, false);
    assert.equal(loginAgain.json.user.fullName, 'Trần Minh Khôi');
    assert.equal(loginAgain.json.user.className, '12A1');
    assert.equal(loginAgain.json.user.school, 'THPT Chu Văn An');
    googleUserToken = loginAgain.json.token;

    // Local password login before setting password fails gracefully (no 500 bcrypt crash)
    const noPwdLogin = await apiFetch(baseUrl, '/auth/login', {
      method: 'POST',
      body: { email: 'hs.google.new@thpt.test.vn', password: 'anypassword' },
    });
    assert.equal(noPwdLogin.status, 400);
    assert.equal(noPwdLogin.json.code, 'GOOGLE_ACCOUNT_NO_PASSWORD');

    // Google user can set an optional local password without currentPassword
    const setPwdRes = await apiFetch(baseUrl, '/auth/password', {
      method: 'PUT',
      token: googleUserToken,
      body: { newPassword: 'GoogleUser@2025' },
    });
    assert.equal(setPwdRes.status, 200);
    assert.equal(setPwdRes.json.hasPassword, true);

    const pwdLogin = await apiFetch(baseUrl, '/auth/login', {
      method: 'POST',
      body: { email: 'hs.google.new@thpt.test.vn', password: 'GoogleUser@2025' },
    });
    assert.equal(pwdLogin.status, 200);
    assert.equal(pwdLogin.json.user.hasPassword, true);
  });

  it('persists className on normal register + profile and links existing local user on Google login', async () => {
    const regRes = await apiFetch(baseUrl, '/auth/register', {
      method: 'POST',
      body: {
        fullName: 'Lê Thị Thường',
        email: 'local.existing@thpt.test.vn',
        password: 'Password@123',
        role: 'student',
        className: '11B2',
        school: 'THPT Nguyễn Trãi',
      },
    });
    assert.equal(regRes.status, 201);
    assert.equal(regRes.json.user.className, '11B2');
    assert.equal(regRes.json.user.school, 'THPT Nguyễn Trãi');

    const profileRes = await apiFetch(baseUrl, '/auth/profile', {
      method: 'PUT',
      token: regRes.json.token,
      body: {
        fullName: 'Lê Thị Thường',
        className: '12B2',
        school: 'THPT Nguyễn Trãi',
      },
    });
    assert.equal(profileRes.status, 200);
    assert.equal(profileRes.json.user.className, '12B2');

    // Same verified email logs in via Google without losing profile or duplicating account
    const linkRes = await apiFetch(baseUrl, '/auth/google', {
      method: 'POST',
      body: { credential: 'cred-existing-local' },
    });
    assert.equal(linkRes.status, 200);
    assert.equal(linkRes.json.requiresProfileCompletion, false);
    assert.equal(linkRes.json.user.fullName, 'Lê Thị Thường');
    assert.equal(linkRes.json.user.className, '12B2');
  });
});

