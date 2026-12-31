import { sign } from 'node:crypto';
import { readFileSync } from 'node:fs';

const ASC_ORIGIN = 'https://api.appstoreconnect.apple.com';
const { expo } = JSON.parse(readFileSync(new URL('../../apps/mobile/app.json', import.meta.url)));
const { GITHUB_REF_TYPE, GITHUB_REF_NAME, VERSION_NAME } = process.env;
const version = (GITHUB_REF_TYPE === 'tag'
  ? GITHUB_REF_NAME.replace(/^v/, '')
  : VERSION_NAME || expo.version).split('-')[0];

if (!/^\d+(?:\.\d+){0,2}$/.test(version)) {
  throw new Error('Expected a numeric iOS version, for example 0.5.2.');
}

const buildNumber = process.argv[2] === '--testflight'
  ? await nextBuildNumber(expo.ios.bundleIdentifier, version)
  : 1;
console.log(`version_name=${version}\nversion_code=${buildNumber}`);

async function nextBuildNumber(bundleId, version) {
  const { APPLE_API_KEY_ID, APPLE_API_ISSUER_ID, APPLE_API_KEY_CONTENT } = process.env;
  if (!APPLE_API_KEY_ID || !APPLE_API_ISSUER_ID || !APPLE_API_KEY_CONTENT) {
    throw new Error('App Store Connect credentials are required to allocate a TestFlight build number.');
  }

  const encode = (value) => Buffer.from(JSON.stringify(value)).toString('base64url');
  const expires = Math.floor(Date.now() / 1000) + 300;
  const claims = [
    encode({ alg: 'ES256', kid: APPLE_API_KEY_ID, typ: 'JWT' }),
    encode({ iss: APPLE_API_ISSUER_ID, exp: expires, aud: 'appstoreconnect-v1' }),
  ].join('.');
  const signature = sign('sha256', Buffer.from(claims), {
    key: APPLE_API_KEY_CONTENT,
    dsaEncoding: 'ieee-p1363',
  }).toString('base64url');
  const authorization = `Bearer ${claims}.${signature}`;

  async function get(path, params) {
    const url = new URL(path, ASC_ORIGIN);
    if (url.origin !== ASC_ORIGIN) {
      throw new Error('Unexpected App Store Connect pagination URL.');
    }
    if (params) url.search = new URLSearchParams(params);
    const response = await fetch(url, {
      headers: { authorization },
      redirect: 'error',
      signal: AbortSignal.timeout(30_000),
    });
    if (!response.ok) {
      throw new Error(`App Store Connect GET ${url.pathname} failed (HTTP ${response.status}).`);
    }
    return response.json();
  }

  const { data: apps } = await get('/v1/apps', { 'filter[bundleId]': bundleId });
  if (apps.length !== 1) throw new Error(`Expected one App Store Connect app for ${bundleId}.`);

  // Upload records include builds that are still processing.
  let page = await get(`/v1/apps/${apps[0].id}/buildUploads`, {
    'filter[platform]': 'IOS',
    'filter[cfBundleShortVersionString]': version,
    'fields[buildUploads]': 'cfBundleVersion',
    limit: '200',
  });
  let highest = 0n;
  for (;;) {
    for (const { attributes: { cfBundleVersion } } of page.data) {
      const major = /^(\d+)(?:\.\d+){0,2}$/.exec(cfBundleVersion)?.[1];
      if (major === undefined) throw new Error(`Unexpected iOS build number: ${cfBundleVersion}`);
      const number = BigInt(major);
      if (number > highest) highest = number;
    }
    if (!page.links?.next) return highest + 1n;
    page = await get(page.links.next);
  }
}
