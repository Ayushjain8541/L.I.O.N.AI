import { defineConfig } from 'wxt';
import { recordingKey } from './recording';

const recording = process.env.LION_RECORDING === '1';
const service = process.env.WXT_TRUTHGUARD_ORIGIN;
if (service) {
  const url = new URL(service);
  if (url.href !== `${url.origin}/` || (url.protocol !== 'https:' &&
      !(url.protocol === 'http:' && url.hostname === '127.0.0.1'))) {
    throw new Error('WXT_TRUTHGUARD_ORIGIN must be an HTTPS origin or local http://127.0.0.1:port');
  }
}

export default defineConfig({
  ...(recording && { outDirTemplate: 'recording' }),
  modules: ['@wxt-dev/module-react', '@wxt-dev/auto-icons'],
  autoIcons: { baseIconPath: 'assets/icon.svg' },
  manifest: {
    ...(recording && { key: recordingKey }),
    name: 'L.I.O.N.',
    description: 'Check what a page is asking you to do, on this device.',
    action: { default_title: 'L.I.O.N.' },
    permissions: ['activeTab', 'scripting', 'alarms', 'storage'],
    host_permissions: service ? [] : ['https://vouchers.cdc.gov.sg/*', 'https://www.govbenefits.gov.sg/*'],
    optional_host_permissions: ['https://*/*', 'http://*/*'],
  },
});
