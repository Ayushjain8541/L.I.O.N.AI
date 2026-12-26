import { leoPortrait } from '../../portrait';
import { createRoot } from 'react-dom/client'
import { CirclePanel } from '@lion/circle/panel'
import { getLanguage } from '../../language'
import { companionOrigin, getCircle, rememberPairing } from '../../circle'
import '@lion/circle/style.css'
import './page.css'

getLanguage().then(language => {
  const zh = language === 'zh-Hans'
  const title = zh ? '信任圈' : 'Trusted Circle'
  document.documentElement.lang = language
  document.title = `${title} | L.I.O.N.`
  createRoot(document.getElementById('root')!).render(
    <main className="circle-main">
      <header><span ref={leoPortrait} aria-hidden="true" data-mood={'idle'} style={{display:"inline-block",flex:"none",width:44,height:44}}><img src="/icons/48.png" alt="" width="44" height="44" /></span> L.I.O.N.</header>
      <h1>{title}</h1>
      <CirclePanel circle={getCircle()} language={language} companionOrigin={companionOrigin} onPairing={rememberPairing} />
      <a href={`${companionOrigin}/recovery#${language}`} target="_blank" rel="noreferrer">
        {zh ? '我被骗了' : 'I’ve been scammed'}
      </a>
    </main>,
  )
})
