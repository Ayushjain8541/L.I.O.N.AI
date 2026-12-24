import { execFileSync, spawn, type ChildProcess } from 'node:child_process';
import { once } from 'node:events';
import { resolve } from 'node:path';
import { createInterface } from 'node:readline';
import { chromium, type BrowserContext } from '@playwright/test';
import { createDemo } from '../../demo/src/server.ts';
import { startDemo } from '../../../packages/circle/demo/server.ts';
import { recordingId, recordingOrigin } from '../recording.ts';

// Only the explicit automated rehearsal answers prompts in this disposable profile.
const check = process.argv.includes('--check');
const pair = process.env.CIRCLE_DEMO === '1';
const live = process.env.LION_LIVE_OLLAMA === '1';
const recording = process.argv.includes('--recording');
const hostedIndex = process.argv.indexOf('--hosted');
if (recording && (hostedIndex !== -1 || pair || live)) throw new Error('Run --recording on its own.');
const hosted = recording ? recordingOrigin : hostedIndex === -1 ? undefined : process.argv[hostedIndex + 1];
if (hostedIndex !== -1 && (!hosted?.startsWith('https://') || !URL.canParse(hosted) ||
    new URL(hosted).origin !== hosted || pair || live)) {
  throw new Error('Use --hosted https://your-trusted-origin alone, without a trailing slash, Circle or Ollama.');
}
const rehearsal = process.argv.includes('--rehearse') ? await import('./rehearse.ts') : undefined;
if (rehearsal && (check || !pair || !live)) {
  throw new Error('--rehearse requires CIRCLE_DEMO=1 and LION_LIVE_OLLAMA=1, without --check.');
}
const host = '127.0.0.1';
const port = Number(process.env.CIRCLE_COMPANION_PORT ?? 43107);
if (!Number.isInteger(port) || port < 1024 || port > 65535) throw new Error('Invalid companion port');
const origin = `http://${host}:${port}`;
const bank = createDemo();
let circle: Awaited<ReturnType<typeof startDemo>> | undefined;
let next: ChildProcess | undefined;
let chrome: BrowserContext | undefined;
const env = {
  PATH: process.env.PATH, HOME: process.env.HOME, TMPDIR: process.env.TMPDIR,
  SystemRoot: process.env.SystemRoot, USERPROFILE: process.env.USERPROFILE, TEMP: process.env.TEMP,
  LION_RECORDING: recording ? '1' : '0',
  NEXT_TELEMETRY_DISABLED: '1',
  NEXT_PUBLIC_SUPABASE_URL: '', NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: '',
  WXT_SUPABASE_URL: '', WXT_SUPABASE_PUBLISHABLE_KEY: '', WXT_TRUTHGUARD_ORIGIN: '',
};

try {
  if (pair) circle = await startDemo({
    port: Number(process.env.CIRCLE_PORT ?? 43207), companionPort: port, provider: rehearsal?.simulateEmail,
  });
  const demoUrl = circle?.url ?? '';
  if (pair || live) {
    execFileSync('pnpm', ['--filter', '@lion/companion', 'build'], {
      env: { ...env, NEXT_PUBLIC_CIRCLE_DEMO_URL: demoUrl }, stdio: 'inherit',
    });
  }
  execFileSync(process.execPath, ['node_modules/wxt/bin/wxt.mjs', 'build'], {
    env: {
      ...env, WXT_COMPANION_URL: hosted ?? (pair || live ? origin : ''), WXT_CIRCLE_DEMO_URL: demoUrl,
      WXT_TRUTHGUARD_ORIGIN: hosted ?? '',
      WXT_AI_ORIGIN: hosted ?? (live ? origin : ''), WXT_JUDGE_LIVE_OLLAMA: live ? '1' : '',
    },
    stdio: 'inherit',
  });
  bank.listen(0, host);
  await once(bank, 'listening');
  const address = bank.address();
  if (!address || typeof address === 'string') throw new Error('Bank unavailable');
  const path = resolve(recording ? '.output/recording' : '.output/chrome-mv3');
  chrome = rehearsal ? await rehearsal.launch() : await chromium.launchPersistentContext('', {
    channel: 'chromium', headless: check, viewport: null,
    args: [`--disable-extensions-except=${path}`, `--load-extension=${path}`],
  });
  const worker = chrome.serviceWorkers()[0] ?? await chrome.waitForEvent('serviceworker', { timeout: 10_000 });
  const extension = new URL(worker.url());
  if (recording && extension.hostname !== recordingId) throw new Error('Unexpected recording extension ID.');
  if (pair || live) {
    next = spawn(process.execPath, ['node_modules/next/dist/bin/next', 'start', '--hostname', host, '--port', String(port)], {
      cwd: '../companion', stdio: ['ignore', 'pipe', 'inherit'],
      env: { ...env, NEXT_PUBLIC_CIRCLE_DEMO_URL: demoUrl,
        LION_AI_EXTENSION_ID: extension.hostname, LION_AI_PROVIDER: live ? 'ollama' : '', LION_OLLAMA_PORT: '11434' },
    });
    const lines = createInterface({ input: next.stdout! });
    let ready = false;
    for await (const line of lines) {
      if (line.includes('Ready')) {
        ready = true;
        break;
      }
    }
    if (!ready) throw new Error('Companion unavailable. Check the loopback ports.');
  }
  if (live) {
    const load = await fetch(`http://${host}:11434/api/generate`, {
      method: 'POST', headers: { 'content-type': 'application/json' }, redirect: 'error',
      body: JSON.stringify({ model: 'gemma2:9b', stream: false }), signal: AbortSignal.timeout(20_000),
    });
    if (!load.ok || !(await load.json()).done) throw new Error('Local gemma2:9b must already be installed.');
    console.log('Live local gemma2:9b ready. Enable optional AI checks in extension Settings to use it.');
  }
  const bankOrigin = `http://${host}:${address.port}`;
  await rehearsal?.watchTraffic(chrome, bankOrigin, origin, demoUrl);
  const judge = chrome.pages()[0]!;
  await judge.goto(new URL(`/judge.html?port=${address.port}`, extension).href);
  await judge.getByRole('button', { name: 'Allow simulator access' }).waitFor({ timeout: 5000 });
  if (hosted) {
    await judge.getByText(/AI off.*GPT-6 Luna/).waitFor({ timeout: 5000 });
    if (check && recording) {
      const [settings] = await Promise.all([
        chrome.waitForEvent('page', { timeout: 5000 }),
        judge.getByRole('link', { name: 'AI settings' }).click(),
      ]);
      await settings.getByLabel('AI demo pass').waitFor({ timeout: 5000 });
      await settings.close();
    }
    console.log(`Hosted AI at ${hosted}. AI starts off. Use AI settings before recording to opt in.`);
  }
  console.log(`Judge view ready. Independent simulated bank: ${bankOrigin}/ledger`);
  if (pair) {
    console.log(`Simulated Trusted Circle, push and email. Contact: ${origin}/circle`);
    const senior = await chrome.newPage();
    await senior.goto(new URL('/circle.html', extension).href);
    const contact = await chrome.newPage();
    if (rehearsal) await contact.setViewportSize({ width: 390, height: 844 });
    // The automated flow uses English labels even on a Chinese-language host.
    await contact.goto(`${origin}/circle${rehearsal ? '#en' : ''}`);
    if (rehearsal) await rehearsal.run(judge, senior, contact, bankOrigin);
  }
  await judge.bringToFront();
  if (!check && !rehearsal) {
    console.log('Close Chrome or press Ctrl+C to end this disposable session.');
    await chrome.waitForEvent('close', { timeout: 0 });
  }
} finally {
  next?.kill();
  await chrome?.close();
  bank.close();
  bank.closeAllConnections();
  await circle?.close();
}
