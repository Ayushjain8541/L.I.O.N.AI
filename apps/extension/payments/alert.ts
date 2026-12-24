import { loadCircle } from '@lion/circle';
import { sendAlert } from '@lion/circle/requests';
import { deliveryText } from '@lion/circle/summary';
import { getCircle } from '../circle';
import { mayObserve } from '../commitments/memory';
import type { Language } from '../language';

// The monitor has discarded the native submission. Only the worker sees
// the session and pairing. Never let this network work delay the guard.
export async function cancelledAlert(origin: string, incident: string, language: Language) {
  const zh = language === 'zh-Hans';
  try {
    const circle = getCircle();
    if (!circle || !await mayObserve(origin)) return;
    const pair = (await loadCircle(circle))?.outgoing;
    if (!pair?.accepted_at || !pair.contact_id) {
      return zh ? '未发出提醒。本机没有已启用的配对。' : 'No alert sent. No active pairing on this device.';
    }
    const result = await sendAlert(circle, pair.id, incident, 'cancelled');
    const label = circle.simulation ? (zh ? '模拟 · ' : 'Simulation · ') : '';
    return label + deliveryText(result, zh);
  } catch {
    return deliveryText('unknown', zh);
  }
}
