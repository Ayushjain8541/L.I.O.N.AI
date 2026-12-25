import { useState } from 'react';
import { currentSite, type Site } from '../../site';
import { saveLanguage, type Language } from '../../language';
import { MemorySettings } from '../../commitments/MemorySettings';
import { AiSettings } from '../../investigation/AiSettings';

interface Props {
  site?: Site | null;
  refresh: (site: Site | null) => void;
  back: () => void;
  language: Language;
  changeLanguage: (language: Language) => void;
}

export function Settings({ site, refresh, back, language, changeLanguage }: Props) {
  const [error, setError] = useState(false);
  const [saveFailed, setSaveFailed] = useState(false);
  const zh = language === 'zh-Hans';

  async function chooseLanguage(next: Language) {
    try {
      await saveLanguage(next);
      void chrome.storage.local.set({leoLanguage:next}).catch(()=>{});
      setSaveFailed(false);
    } catch {
      setSaveFailed(true);
    }
    changeLanguage(next);
  }

  async function toggleAccess() {
    if (!site) return;
    const permission = { origins: [site.pattern] };
    try {
      if (site.allowed) await chrome.permissions.remove(permission);
      else await chrome.permissions.request(permission);
      const updated = await currentSite();
      refresh(updated);
      setError(updated?.allowed === site.allowed);
    } catch {
      setError(true);
    }
  }

  return (
    <main>
      <button className="plain" autoFocus onClick={back}>
        <span aria-hidden="true">←</span> {zh ? '返回' : 'Back'}
      </button>
      <h1>{zh ? '设置' : 'Settings'}</h1>
      <label>
        <span lang="en">Language</span> / <span lang="zh-Hans">语言</span>
        <select value={language} onChange={(e) => chooseLanguage(e.target.value as Language)}>
          <option lang="en" value="en">English</option>
          <option lang="zh-Hans" value="zh-Hans">简体中文</option>
        </select>
      </label>
      {saveFailed && <p role="alert">{zh ? '无法保存语言设置。' : 'I couldn’t save this language choice.'}</p>}
      {site?.guidanceOnly && (
        <p>{zh ? 'L.I.O.N. 只会定期查阅公开指南，不会监控您在此网站的活动。' :
          'L.I.O.N. refreshes public guidance here. Your visits are not monitored.'}</p>
      )}
      {site && !site.guidanceOnly && (
        <section>
          <h2>{zh ? '网站访问权限' : 'Site access'}</h2>
          <p>{zh ? `每次访问 ${site.hostname} 时，允许 L.I.O.N. 在此设备上检查网页请求。` :
            `Allow L.I.O.N. to check requests on ${site.hostname} on this device whenever you visit.`}</p>
          <p>{zh ? '记忆开启时，送货表单的资料请求和提交情况会在此设备上保留 30 天。L.I.O.N. 不会保存您填写的内容。' :
            'With memory on, delivery form requests and outcomes stay on this device for 30 days. L.I.O.N. never saves what you type in those forms.'}</p>
          <button onClick={toggleAccess}>
            {site.allowed ? (zh ? '停止访问此网站' : 'Turn off site access') : (zh ? '允许访问此网站' : 'Allow site access')}
          </button>
          {error && <p role="alert">{zh ? '网站访问权限未更改。您仍可要求检查。' :
            'Site access hasn’t changed. You can still ask for a check.'}</p>}
        </section>
      )}
      <MemorySettings zh={zh} />
      <AiSettings zh={zh} />
      <section>
        <a href="/circle.html" target="_blank" rel="noreferrer">{zh ? '信任圈' : 'Trusted Circle'}</a>
        <p>{zh ? '邀请或移除可信联系人（可选）。' : 'Invite or remove a trusted contact. This is optional.'}</p>
      </section>
    </main>
  );
}
