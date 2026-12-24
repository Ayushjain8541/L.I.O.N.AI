import { useEffect, useState } from 'react';
import { currentSite, type Site } from '../../site';
import { getLanguage, type Language } from '../../language';
import { Home } from './Home';
import { Settings } from './Settings';
import { AiSettings } from '../../investigation/AiSettings';
import './popup.css';

export function App() {
  const [site, setSite] = useState<Site | null>();
  const [language, setLanguage] = useState<Language>();
  const [settings, setSettings] = useState(false);
  useEffect(() => {
    currentSite().then(setSite, () => setSite(null));
    getLanguage().then(setLanguage);
  }, []);
  useEffect(() => {
    if (language) document.documentElement.lang = language;
  }, [language]);

  if (site === undefined || !language) return null;
  if (location.hash === '#ai') {
    const zh = language === 'zh-Hans';
    return <main>
      <h1>{zh ? 'L.I.O.N. AI 设置' : 'L.I.O.N. AI settings'}</h1>
      <AiSettings zh={zh} />
      <button className="plain" onClick={() => window.close()}>{zh ? '关闭此标签页' : 'Close this tab'}</button>
    </main>;
  }
  if (settings) {
    return (
      <Settings site={site} refresh={setSite} back={() => setSettings(false)}
        language={language} changeLanguage={setLanguage} />
    );
  }
  return <Home site={site} language={language} openSettings={() => setSettings(true)} />;
}
