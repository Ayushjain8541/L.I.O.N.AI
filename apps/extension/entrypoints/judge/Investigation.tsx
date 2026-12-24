import { aiConfigured, hostedAi } from '../../investigation/client';
import type { History, Reading } from './simulator';

export function Investigation({ zh, counts: m, active, consent }: {
  zh: boolean; counts?: Reading['counts']; active?: History; consent: boolean;
}) {
  const t = (en: string, cn: string) => zh ? cn : en;
  const unknown = t('Unknown', '未知');
  const live = import.meta.env.WXT_JUDGE_LIVE_OLLAMA;
  const source = hostedAi ? t('Cloud configured · OpenAI GPT-6 Luna', '已配置云端服务 · OpenAI GPT-6 Luna')
    : live === '1' ? t('Live Ollama configured · gemma2:9b', '已配置实时 Ollama · gemma2:9b')
    : live === '0' ? t('Controlled service · simulated calls', '模拟服务 · 模拟调用') : t('Unverified provider', '服务商未经核实');
  const status = !aiConfigured ? t('Local only', '仅本地检查')
    : consent ? t('AI enabled', 'AI 已开启') : t('AI off', 'AI 已关闭');
  const reads = m && [
    m['compare-instalment'] && `${t('Final instalment', '装修尾款')} × ${m['compare-instalment']}`,
    m['compare-order'] && `${t('Appliance order', '电器订单')} × ${m['compare-order']}`,
    m['cdc-mobile'] && `CDC × ${m['cdc-mobile']}`,
    m['gst-payout'] && `GST × ${m['gst-payout']}`,
    m.clarify && `${t('Clarification requested', '请求澄清')} × ${m.clarify}`,
    m.failures && `${t('Unavailable', '无法使用')} × ${m.failures}`,
    m.pending && `${t('Pending', '等待结果')} × ${m.pending}`,
  ].filter(Boolean);
  return <section aria-labelledby="investigation" className="investigation">
    <div className="line">
      <h2 id="investigation">{t('Investigation', '调查')}</h2>
      <p>{active && `${active} · `}{status}{aiConfigured && ` · ${source}`}</p>
      {hostedAi && <a href="/popup.html#ai" target="_blank" rel="noreferrer">{t('AI settings', 'AI 设置')}</a>}
    </div>
    <dl>
      <div><dt>{t('Agent-selected checks', '智能体选择的检查')}</dt>
        <dd>{reads?.join(' · ') || (m ? t('None recorded', '暂无记录') : '—')}</dd></div>
      <div><dt>{t('API requests', 'API 请求')}</dt><dd>{m?.requests ?? '—'}</dd></div>
      <div><dt>{t('Model calls', '模型调用')}</dt><dd>{!m ? '—' : m.requests > m.modelCalls
        ? (m.modelCalls ? `≥ ${m.modelCalls}` : unknown) : m.modelCalls}</dd></div>
      <div><dt>{t('HTTP time', 'HTTP 耗时')}</dt><dd>{!m ? '—' : m.pending ? unknown : `${m.elapsedMs} ms`}</dd></div>
      <div><dt>{t('Est. cost', '预估费用')}</dt><dd>{!m ? '—' : m.failures || m.pending ? unknown
        : m.estimatedMicroUsd ? `US$${(m.estimatedMicroUsd / 1_000_000).toFixed(6)}` : 'US$0'}</dd></div>
    </dl>
  </section>;
}
