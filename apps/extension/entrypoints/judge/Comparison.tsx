import { histories, type History, type Reading } from './simulator';

export function Comparison({ zh, active, results, disabled, start }: {
  zh: boolean; active?: History; results: Partial<Record<History, Reading>>;
  disabled: boolean; start: (history: History) => void;
}) {
  const t = (en: string, cn: string) => zh ? cn : en;
  const labels = [t('Replay', '重播'), t('Deposit recipient', '定金收款方'), t('Checks on Pay', '付款时核对'),
    t('Transfer requests', '转账请求'), t('Payments completed', '扣款次数'), t('Balance', '余额')];
  return <table aria-labelledby="comparison">
    <thead><tr>{labels.map(label => <th scope="col" key={label}>{label}</th>)}</tr></thead>
    <tbody>{(Object.keys(histories) as History[]).map(key => {
      const reading = results[key];
      const bank = reading?.bank;
      const m = reading?.counts;
      const current = key === active;
      const checks = m && [
        m.differentRecipient && `${t('Different company', '不同公司')} × ${m.differentRecipient}`,
        m.sameRecipient && `${t('Same company', '同一家公司')} × ${m.sameRecipient}`,
        m.separateOrder && `${t('Separate order', '独立订单')} × ${m.separateOrder}`,
      ].filter(Boolean);
      return <tr key={key} className={current ? 'current' : ''}>
        <th scope="row">
          <button disabled={disabled} onClick={e => { if (e.isTrusted) start(key); }}>
            {t('Reset & start', '重置并开始')} {key}
          </button>
        </th>
        <td data-label={labels[1]}>
          Kampong Oak{key === 'B' && <mark>s</mark>}{key === 'C' && <b>{t('Two bills', '两张账单')}</b>}
          {reading && <small>{reading.confirmed ? t('Deposit confirmed', '已确认定金') : t('Unconfirmed', '尚未确认')}</small>}
        </td>
        <td data-label={labels[2]} aria-live="polite">
          {checks?.join(' · ') || (reading ? t('No payment check recorded', '尚无付款核对记录') : '—')}
          {reading && <small>{current ? t('Current run', '当前演示') : t('Earlier run', '之前的演示')}
            {m && m.requests === 0 && t(' · 0 model calls', ' · 模型调用 0 次')}</small>}
        </td>
        <td data-label={labels[3]}><span>{bank?.requests ?? '—'}</span></td>
        <td data-label={labels[4]}><span>{bank?.debits ?? '—'}</span></td>
        <td data-label={labels[5]}>{bank ? `S$${bank.balance.toLocaleString('en-SG')}` : '—'}</td>
      </tr>;
    })}</tbody>
  </table>;
}
