import assert from 'node:assert/strict';
import { before, test } from 'node:test';
import type { NextConfig } from 'next';
import { unstable_getResponseFromNextConfig } from 'next/experimental/testing/server';

let nextConfig: NextConfig;

before(async () => {
  const originalMode = process.env.NODE_ENV;
  try {
    Object.assign(process.env, { NODE_ENV: 'production' });
    nextConfig = (await import('../next.config')).default;
  } finally {
    if (originalMode === undefined) Reflect.deleteProperty(process.env, 'NODE_ENV');
    else Object.assign(process.env, { NODE_ENV: originalMode });
  }
});

test('production loopback requests keep HTTP usable without dropping the other protections', async () => {
  for (const host of ['localhost', 'localhost:3000', 'localhost:55271', '127.0.0.1:3000', '[::1]:3000']) {
    const response = await unstable_getResponseFromNextConfig({
      url: `http://${host}/login`,
      nextConfig,
    });
    const csp = response.headers.get('content-security-policy') ?? '';
    assert(!csp.includes('upgrade-insecure-requests'), `${host} must not upgrade HTTP login to HTTPS`);
    assert.equal(response.headers.get('strict-transport-security'), null, host);
    assert(csp.includes("form-action 'self'"), host);
    assert(csp.includes("frame-ancestors 'none'"), host);
    assert(!csp.includes("'unsafe-eval'"), host);
    assert.equal(response.headers.get('x-content-type-options'), 'nosniff', host);
  }
});

test('deployed domains retain HTTPS protections, including names that resemble loopback addresses', async () => {
  for (const host of ['ledger.example.com', 'localhost.example.com', '127.0.0.1.example.com']) {
    const response = await unstable_getResponseFromNextConfig({
      url: `https://${host}/login`,
      nextConfig,
    });
    assert(response.headers.get('content-security-policy')?.includes('upgrade-insecure-requests'), host);
    assert.equal(response.headers.get('strict-transport-security'), 'max-age=31536000; includeSubDomains', host);
  }
});

test('forwarding headers alone cannot disable HTTPS protections for a deployed host', async () => {
  const response = await unstable_getResponseFromNextConfig({
    url: 'https://ledger.example.com/login',
    headers: { 'x-forwarded-host': 'localhost:3000', 'x-forwarded-proto': 'http' },
    nextConfig,
  });
  assert(response.headers.get('content-security-policy')?.includes('upgrade-insecure-requests'));
  assert(response.headers.has('strict-transport-security'));
});

test('the local service worker still bypasses browser HTTP caching', async () => {
  const response = await unstable_getResponseFromNextConfig({
    url: 'http://localhost:3000/sw.js',
    nextConfig,
  });
  assert.equal(response.headers.get('cache-control'), 'no-cache, no-store, must-revalidate');
  assert(!response.headers.get('content-security-policy')?.includes('upgrade-insecure-requests'));
});
