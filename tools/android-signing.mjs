#!/usr/bin/env node
import { existsSync, mkdirSync, openSync, writeFileSync, closeSync, readdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const android = join(root, 'android');
const keystore = join(android, 'release.jks');
const properties = join(android, 'keystore.properties');
const names = ['ANDROID_KEYSTORE', 'ANDROID_STORE_PASSWORD', 'ANDROID_KEY_ALIAS', 'ANDROID_KEY_PASSWORD'];

function fail(message) {
  console.error(message);
  process.exitCode = 1;
}

function checkSecrets() {
  const missing = names.filter((name) => !process.env[name]);
  if (missing.length) {
    throw new Error(`Missing Android signing secrets: ${missing.join(', ')}`);
  }
}

// Java Properties.load(InputStream) expects ISO-8859-1 with Unicode escapes.
function propertyValue(value) {
  return [...value].map((character, index) => {
    const code = character.codePointAt(0);
    if (code === 0) throw new Error('Android signing secret contains NUL');
    if (character === '\\') return '\\\\';
    if (character === '\n') return '\\n';
    if (character === '\r') return '\\r';
    if (character === '\t') return '\\t';
    if (character === '\f') return '\\f';
    if (index === 0 && character === ' ') return '\\ ';
    if (code < 32 || code > 126) {
      return character.split('').map((unit) => `\\u${unit.charCodeAt(0).toString(16).padStart(4, '0')}`).join('');
    }
    return character;
  }).join('');
}

function decodeKeystore(value) {
  const base64 = value.replace(/\s/g, '');
  if (!base64 || !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(base64)) {
    throw new Error('ANDROID_KEYSTORE is not valid Base64');
  }
  const bytes = Buffer.from(base64, 'base64');
  if (bytes.length < 32 || bytes.toString('base64') !== base64) {
    throw new Error('ANDROID_KEYSTORE is not a valid keystore payload');
  }
  return bytes;
}

function prepare() {
  checkSecrets();
  if (existsSync(keystore) || existsSync(properties)) {
    throw new Error('Android signing files already exist; refusing to overwrite them');
  }
  const bytes = decodeKeystore(process.env.ANDROID_KEYSTORE);
  const content = [
    'storeFile=release.jks',
    `storePassword=${propertyValue(process.env.ANDROID_STORE_PASSWORD)}`,
    `keyAlias=${propertyValue(process.env.ANDROID_KEY_ALIAS)}`,
    `keyPassword=${propertyValue(process.env.ANDROID_KEY_PASSWORD)}`,
    '',
  ].join('\n');
  mkdirSync(android, { recursive: true });
  const fd = openSync(keystore, 'wx', 0o600);
  try {
    writeFileSync(fd, bytes);
  } finally {
    closeSync(fd);
  }
  try {
    const propsFd = openSync(properties, 'wx', 0o600);
    try { writeFileSync(propsFd, content); } finally { closeSync(propsFd); }
  } catch (error) {
    // Keep the new keystore in the runner for diagnosis; never overwrite user files.
    throw error;
  }
  console.log('Android signing material prepared in ignored files.');
}

function tool(name) {
  const home = process.env.ANDROID_HOME || process.env.ANDROID_SDK_ROOT;
  if (!home) throw new Error('ANDROID_HOME is required for APK verification');
  const suffix = process.platform === 'win32' ? (name === 'apksigner' ? '.bat' : '.exe') : '';
  const executable = join(home, 'build-tools', '36.0.0', `${name}${suffix}`);
  if (!existsSync(executable)) throw new Error(`${name} not found in Android build-tools 36.0.0`);
  return executable;
}

function run(executable, args) {
  const result = spawnSync(executable, args, { cwd: root, encoding: 'utf8', windowsHide: true, shell: process.platform === 'win32' });
  if (result.status !== 0) throw new Error(`APK verification tool failed: ${executable.split(/[\\/]/).at(-1)}`);
  return result.stdout;
}

function verifyApks() {
  const signer = tool('apksigner');
  const aapt = tool('aapt');
  const digests = [];
  for (const [flavor, expectedId] of [['mobile', 'space.voidbrowser'], ['tv', 'space.voidbrowser.tv']]) {
    const directory = join(android, 'app', 'build', 'outputs', 'apk', flavor, 'release');
    if (!existsSync(directory)) throw new Error(`Missing ${flavor} release APK directory`);
    const apks = readdirSync(directory).filter((file) => file.endsWith('.apk'));
    if (apks.length !== 1) throw new Error(`Expected exactly one ${flavor} release APK`);
    const apk = join('android', 'app', 'build', 'outputs', 'apk', flavor, 'release', apks[0]);
    const output = run(signer, ['verify', '--print-certs', apk]);
    const digest = output.match(/Signer #1 certificate SHA-256 digest: ([0-9a-f]{64})/i)?.[1];
    const dn = output.match(/Signer #1 certificate DN: (.+)/)?.[1];
    if (!digest || !dn || /Android Debug/i.test(dn)) throw new Error(`${flavor} APK is unsigned or debug-signed`);
    const badging = run(aapt, ['dump', 'badging', apk]);
    if (!badging.includes(`package: name='${expectedId}'`)) throw new Error(`${flavor} APK application ID mismatch`);
    digests.push(digest.toLowerCase());
    console.log(`${flavor} release APK verified: ${expectedId}, certificate SHA-256 ${digest}`);
  }
  if (digests[0] !== digests[1]) throw new Error('Mobile and TV release certificates differ');
}

try {
  switch (process.argv[2]) {
    case 'check': checkSecrets(); console.log('Four Android signing secrets are present.'); break;
    case 'prepare': prepare(); break;
    case 'paths':
      console.log(`Keystore path: ${keystore}`);
      console.log(`Gradle properties path: ${properties}`);
      console.log(`Gradle storeFile resolves to: ${join(android, 'release.jks')}`);
      break;
    case 'verify-apks': verifyApks(); break;
    default: throw new Error('Usage: android-signing.mjs check|prepare|paths|verify-apks');
  }
} catch (error) {
  fail(error.message);
}
