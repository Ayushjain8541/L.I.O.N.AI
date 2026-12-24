import { useEffect, useState } from 'react';
import { currentSite, type Site } from '../../site';
import { getLanguage, type Language } from '../../language';
import { Home } from './Home';
import { Settings } from './Settings';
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
  if (settings) {
    return (
      <Settings site={site} refresh={setSite} back={() => setSettings(false)}
        language={language} changeLanguage={setLanguage} />
    );
  }
  return <Home site={site} language={language} openSettings={() => setSettings(true)} />;
}
