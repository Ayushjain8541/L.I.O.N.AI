import { deleteRecord, forgetRoutine, type RecordOfRequest, type Routine } from './memory';
import { categoryNames } from './labels';

interface Props {
  zh: boolean;
  saved: Routine[];
  history: RecordOfRequest[];
  update: (change: Promise<void>) => void;
}

export function DeliverySettings({ zh, saved, history, update }: Props) {
  const expires = (time: number) => (zh ? '到期日：' : 'Expires ') +
    new Date(time).toLocaleDateString(zh ? 'zh-SG' : 'en-SG', { dateStyle: 'long' });
  const outcomes = zh ? {
    requested: '看到资料请求',
    attempted: '尝试提交表单。无法确定资料是否已发出。',
    paused: '已阻止提交表单。网页可能已读取您输入的资料。',
    unknown: '无法确定资料是否已发出。',
  } : {
    requested: 'Request seen',
    attempted: 'Submission attempted. I can’t confirm the site received your details.',
    paused: 'Form submission stopped. The site may have read what you typed.',
    unknown: 'It’s unclear whether your details were sent.',
  };
  return <>
    {saved.length > 0 && <section>
      <h2>{zh ? '熟悉的送货流程' : 'Delivery routines'}</h2>
      {saved.map((routine, i) => (
        <article key={routine.site}>
          <strong id={`routine-${i}`}>{routine.site}</strong>
          <p>{categoryNames(routine.categories, zh)}</p>
          <p>{expires(routine.expiresAt)}</p>
          <button aria-describedby={`routine-${i}`} onClick={() => update(forgetRoutine(routine.site))}>
            {zh ? '忘记此流程' : 'Forget routine'}
          </button>
        </article>
      ))}
    </section>}
    {history.length > 0 && <section>
      <h2>{zh ? '资料请求记录' : 'Requests for your details'}</h2>
      {history.map((record, i) => (
        <article key={`${record.site}:${record.categories}:${record.outcome}`}>
          <div id={`disclosure-${i}`}>
            <strong>{record.site}</strong>
            <p>{categoryNames(record.categories, zh)}</p>
            <p>{outcomes[record.outcome]}</p>
          </div>
          <p>{expires(record.expiresAt)}</p>
          <button aria-describedby={`disclosure-${i}`} onClick={() => update(deleteRecord(record))}>
            {zh ? '删除记录' : 'Delete record'}
          </button>
        </article>
      ))}
    </section>}
  </>;
}
