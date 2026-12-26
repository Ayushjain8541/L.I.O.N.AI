import { useEffect, useState } from 'react';
import { site } from './simulator';

export function Monitor({ allowed, enabled, zh }: { allowed?: boolean; enabled: boolean; zh: boolean }) {
  const t = (en: string, cn: string) => zh ? cn : en;
  const [stats, setStats] = useState<{ pages: number; scans: number }>();
  useEffect(() => {
    if (!allowed) { setStats(undefined); return; }
    let closed = false;
    let timer = 0;
    async function poll() {
      try {
        const tabs = await chrome.tabs.query({url: site.protocol + '//' + site.hostname + '/*'});
        const replies = await Promise.all(tabs.filter(tab => tab.id != null && tab.url?.startsWith(site.origin + '/'))
          .map(tab => chrome.tabs.sendMessage(tab.id!, {type: 'lion:monitor-stats'}, {frameId: 0}).catch(() => null)));
        const live = replies.filter(r => Number.isSafeInteger(r?.scans) && r.scans > 0);
        if (!closed) setStats({pages: live.length, scans: live.reduce((sum, r) => sum + r.scans, 0)});
      } catch { if (!closed) setStats(undefined); }
      if (!closed) timer = window.setTimeout(poll, 1000);
    }
    void poll();
    return () => { closed = true; clearTimeout(timer); };
  }, [allowed]);
  return <section className="monitor line" aria-label={t('Background monitor','后台监测')}>
    <strong>{allowed === false ? t('Waiting for permission','等待授权') : !stats ? t('Checking monitor…','正在检查监测状态…')
      : stats.pages ? t('Monitor connected','监测已连接') : t('No simulator page connected','暂无模拟页面连接')}</strong>
    <span>{t('Connected pages','已连接页面')} <b>{allowed && stats ? stats.pages : '—'}</b></span>
    <span>{t('Page scans','页面扫描')} <b>{allowed && stats ? stats.scans : '—'}</b></span>
    <span>{enabled ? t('Memory on','记忆已开启') : t('Memory off','记忆已关闭')}</span>
    <small>{t('Scans count page loads and updates in connected tabs. They reset on navigation and do not count AI calls.',
      '仅统计已连接页面的加载和更新。切换到新页面后重新计数，不代表 AI 调用次数。')}</small>
  </section>;
}
