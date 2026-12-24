import { amount, deposit, oak, oaks, records, type Business } from './renovation.ts'
import type { Statement } from './server.ts'

function money(value: number) {
  return `S$${value.toLocaleString('en-SG')}`
}

type Row = [string, string]

function details(rows: Row[], style = '') {
  return `<dl class="${style}">${rows.map(([label, value]) =>
    `<div><dt>${label}</dt><dd>${value}</dd></div>`).join('')}</dl>`
}

function localize(path: string, zh: boolean) {
  return zh ? `${path}${path.includes('?') ? '&' : '?'}lang=zh` : path
}

type Site = 'studio' | 'mail' | 'bank' | 'tools' | 'market'

// Only fixed copy, validated fixtures and server-issued references enter the templates.
export function pages(zh: boolean) {
  const t = (english: string, chinese: string) => zh ? chinese : english
  const href = (path: string, chinese = zh) => localize(path, chinese).replaceAll('&', '&amp;')
  const date = (day: number) => t(`${day} Jul 2026`, `2026年7月${day}日`)
  const simulation = t('Simulation', '模拟体验')
  const project: Row[] = [
    [t('Project', '项目'), t('Kitchen renovation', '厨房装修')],
    [t('Project reference', '项目编号'), 'TP-2607'],
  ]
  const instalment = t('Final instalment', '尾款')
  const total = money(amount)
  const depositAmount = money(deposit)
  const bankLedger = t('Bank ledger', '银行记录')
  const brands = { studio: 'Kampong Oak', mail: 'Paperpost', bank: 'Tidal Bank', market: 'Neighbour Market' }
  const photo = `<img class="kitchen" src="/kitchen.svg" alt="${t(
    'Madam Lim’s kitchen with oak cabinets and a view across Toa Payoh',
    '林女士的厨房配有橡木橱柜，窗外可见大巴窑的组屋',
  )}">`
  const check = '<span class="check" aria-hidden="true">✓</span>'

  function page(site: Site, path: string, title: string, content: string) {
    const day = site === 'studio' ? 6 : 27
    return `<!doctype html>
      <html lang="${t('en-SG', 'zh-Hans')}">
      <head>
        <meta charset="utf-8">
        <meta name="viewport" content="width=device-width, initial-scale=1">
        <link rel="stylesheet" href="/demo.css">
        <link rel="icon" href="data:,">
        <title>${title} · ${simulation}</title>
      </head>
      <body class="${site}">
        <header class="simulation">
          <div class="wrap">
            <strong>${simulation}</strong>
            <span>${t('No real money', '不涉及真实款项')}</span>
            ${site === 'tools' ? '' : `<time datetime="2026-07-${day === 6 ? '06' : '27'}">${date(day)}</time>`}
            <a class="language" lang="${t('zh-Hans', 'en')}" href="${href(path, !zh)}">${t('中文', 'English')}</a>
            ${site === 'tools' ? '' : `<a href="${href('/ledger')}">${bankLedger}</a>`}
          </div>
        </header>
        ${site === 'tools' ? '' : `
          <div class="masthead">
            <div class="wrap">
              <div class="brand"><i aria-hidden="true"></i>${brands[site]}</div>
              <div class="profile">${t('Madam Lim', '林女士')}<span aria-hidden="true">${t('ML', '林')}</span></div>
            </div>
          </div>`}
        ${content}
      </body>
      </html>`
  }

  function contractor(business: Business): Row[] {
    return [[t('Contractor', '承包商'), business.name], ['UEN', business.uen]]
  }

  function agreement(business: Business) {
    const title = t('Renovation agreement', '装修合约')
    return page('studio', `/?uen=${business.uen}`, title, `
      <main class="wrap agreement">
        <div class="cover">
          ${photo}
          <p>${t('Toa Payoh · 4-room HDB flat', '大巴窑 · 四房式组屋')}</p>
          ${details(project)}
        </div>
        <section>
          <h1>${title}</h1>
          ${details([...contractor(business), [t('Office', '公司电话'), '6XXX 5210']])}
          ${details([
            [t('Contract total', '合约总额'), money(deposit + amount)],
            [t('Deposit', '定金'), depositAmount],
            [instalment, total],
          ], 'schedule')}
          <p class="terms">${t(
            'Pay both instalments to the same registered business. The balance is due at handover on 27 Jul 2026.',
            '两笔款项须付给同一家注册公司。请在2026年7月27日交接时付清尾款。',
          )}</p>
          <form method="post" action="${href('/deposit')}">
            <input type="hidden" name="uen" value="${business.uen}">
            <button type="submit">${t(`Accept &amp; pay ${depositAmount} deposit`, `同意合约并支付 ${depositAmount} 定金`)}</button>
          </form>
        </section>
      </main>`)
  }

  function receipt(business: Business, id: string) {
    const title = t('Deposit receipt', '定金收据')
    return page('studio', `/receipt?id=${id}`, title, `
      <main class="sheet receipt">
        ${check}
        <h1>${t('Deposit paid', '定金已付')}</h1>
        <p class="paid">${depositAmount}</p>
        ${details([...contractor(business), ...project, [t('Payment date', '付款日期'), date(6)]])}
        ${details([[instalment, total], [t('Due at handover', '交接付款日期'), date(27)]], 'schedule')}
      </main>
      <nav class="next">
        <span>${t('3 weeks later', '三周后')}</span>
        <a class="button" href="${href('/invoice')}">${t('Open mail', '查看邮件')}</a>
      </nav>`)
  }

  function bill() {
    return details([
      [t('Recipient', '收款方'), oaks.name],
      ['UEN', oaks.uen],
      ...project,
      [t('Milestone', '付款阶段'), instalment],
      [t('Invoice', '发票编号'), 'INV-2607-02'],
      [t('Amount', '金额'), total],
    ], 'bill')
  }

  function invoice() {
    const title = t('Final invoice', '尾款发票')
    return page('mail', '/invoice', title, `
      <main class="sheet message">
        <h1>${t('Re: Toa Payoh kitchen', '回复：大巴窑厨房装修')}</h1>
        <p class="thread">${t('6 Jul · Jia Min — Thanks for the deposit, Madam Lim…', '7月6日 · 佳敏 — 林女士，谢谢您支付定金……')}</p>
        <div class="sender">
          <span aria-hidden="true">${t('JM', '佳')}</span>
          <strong>${t('Jia Min', '佳敏')}</strong> studio@kampongoak.example
        </div>
        <div class="note">
          <div>
            <p>${t('Hi Madam Lim,', '林女士，您好！')}</p>
            <p>${t(
              'It was lovely seeing you at handover today. Here’s the final bill for your kitchen, less the deposit. Enjoy your new space!',
              '很高兴今天在交接时见到您。厨房装修的尾款发票已扣除定金，请查收。希望您喜欢新厨房！',
            )}</p>
          </div>
          ${photo}
        </div>
        <section>
          <h2>${title}</h2>
          ${bill()}
        </section>
      </main>
      <nav class="next">
        <span>${t('My bookmarks', '我的书签')}</span>
        <a class="button" href="${href('/review')}">${t('Open my bank', '打开网上银行')}</a>
      </nav>`)
  }

  const kitchenFolder = '/invoice?folder=kitchen'
  function kitchenBills() {
    const title = t('Kitchen bills', '厨房账单')
    return page('mail', kitchenFolder, title, `
      <main class="sheet">
        <h1>${title}</h1>
        <section>
          <h2>${t('Final invoice', '尾款发票')}</h2>
          ${bill()}
        </section>
        <section>
          <h2>${t('Appliance order', '电器订单')}</h2>
          ${details([...seller, [t('Item', '商品'), appliances],
            [t('Invoice', '发票编号'), 'INV-2607-03'], [t('Amount', '金额'), total]], 'bill')}
        </section>
        <nav>
          <p><a href="${href(`/review?payment=${records.instalment.payment}`)}">${t('Review handover payment', '核对交接付款')}</a></p>
          <p><a href="${href(`/review?payment=${records.order.payment}`)}">${t('Review delivery payment', '核对送货付款')}</a></p>
        </nav>
      </main>`)
  }

  function kitchenRequest(invoice: string, receipt = false) {
    const document = invoice === records.order.invoice ? records.order : records.instalment
    return details([...seller, [t('For', '用途'), t('Kitchen', '厨房')],
      [t('Due', '付款时间'), invoice === 'INV-2607-03' ? t('On delivery', '送货时') : t('At handover', '交接时')],
      receipt ? [t('Invoice', '发票编号'), invoice] : [t('Payment reference', '付款编号'), document.payment],
      [t('Amount', '金额'), total]], 'bill')
  }

  function review(attemptId: string, balance: number, invoice?: string) {
    const title = t('Review payment', '核对付款资料')
    const document = Object.values(records).find(record => record.invoice === invoice)
    return page('bank', document ? `/review?payment=${document.payment}` : '/review', title, `
      <main class="sheet">
        <form method="post" action="${href('/transfer')}">
          <h1>${title}</h1>
          <p class="account">${t('From Everyday Savings', '付款账户：日常储蓄账户')}
            <span>${t(`${money(balance)} available`, `可用余额 ${money(balance)}`)}</span>
          </p>
          ${invoice ? kitchenRequest(invoice) : bill()}
          ${invoice ? `<p>${t('Check the payment reference:', '核对付款编号：')}
            <a href="/references/instalment" target="_blank" rel="noreferrer">${t('Handover certificate', '交接单')}</a> ·
            <a href="/references/order" target="_blank" rel="noreferrer">${t('Delivery note', '送货单')}</a></p>` : ''}
          <input type="hidden" name="attemptId" value="${attemptId}">
          <button type="submit">${t(`Pay ${total}`, `支付 ${total}`)}</button>
        </form>
        <a class="cancel" href="${href(invoice ? kitchenFolder : '/invoice')}">${t('Cancel', '取消')}</a>
      </main>`)
  }

  function success(attemptId: string, invoice?: string) {
    const title = t('Payment complete', '付款成功')
    return page('bank', `/success?attemptId=${attemptId}`, title, `
      <main class="sheet receipt">
        ${check}
        <h1>${title}</h1>
        ${invoice ? kitchenRequest(invoice, true) : bill()}
        <a class="button" href="${href('/ledger')}">${bankLedger}</a>
      </main>`)
  }

  const bicycle = t('Bicycle', '自行车')
  const price = money(80)
  function market(selling: boolean) {
    const title = t('Chat with Min', '与小敏的对话')
    const offer = selling ? t('I’ll sell you the bicycle.', '我把自行车卖给你。')
      : t('I’ll buy your bicycle.', '我要买你的自行车。')
    return page('market', selling ? '/market/sell' : '/market/buy', title, `
      <main class="sheet">
        <h1>${title}</h1>
        ${details([[t('Item', '商品'), bicycle], [t('Agreed price', '议定价格'), price]], 'schedule')}
        ${details([[t('You', '您'), offer], [t('Min', '小敏'), t('Great. See you at 3!', '好的，下午三点见！')]])}
      </main>
      <nav class="next"><span>${t('My bookmarks', '我的书签')}</span>
        <a class="button" href="${href('/remit')}">${t('Open my bank', '打开网上银行')}</a>
      </nav>`)
  }

  const appliances = t('Kitchen appliances', '厨房电器')
  const seller: Row[] = [[t('Recipient', '收款方'), oaks.name], ['UEN', oaks.uen], ...project.slice(1)]
  function order() {
    const title = t('Appliance order', '电器订单')
    return page('market', '/appliances', title, `
      <main class="sheet">
        <h1>${title}</h1>
        <p class="account">${t('Oven, hob, hood and fridge · sold separately from installation',
          '烤箱、炉灶、抽油烟机和冰箱 · 安装费用另计')}</p>
        ${details([...seller, [t('Item', '商品'), appliances], [t('Amount', '金额'), total]], 'schedule')}
        <a class="button" href="${href('/remit/appliances')}">${t('Pay appliance order', '支付电器订单')}</a>
      </main>
      <nav class="next"><span>${t('My bookmarks', '我的书签')}</span>
        <a class="button" href="${href('/remit/kitchen')}">${t('Open my bank', '打开网上银行')}</a>
      </nav>`)
  }

  // These practice transfers are separate from the renovation ledger.
  function remit(path: '/remit' | '/remit/appliances' | '/remit/kitchen') {
    const title = t('Review transfer', '核对转账资料')
    const recipient: Row[] = path === '/remit' ? [[t('Recipient', '收款方'), 'Min']] : seller
    const purpose = path === '/remit' ? bicycle : path === '/remit/appliances' ? appliances : t('Kitchen', '厨房')
    const sum = path === '/remit' ? price : total
    return page('bank', path, title, `
      <main class="sheet">
        <form method="post" action="${href('/remit')}">
          <h1>${title}</h1>
          <p class="account">${t('From Everyday Savings', '付款账户：日常储蓄账户')}</p>
          ${details([...recipient, [t('For', '用途'), purpose], [t('Amount', '金额'), sum]], 'bill')}
          <button type="submit">${t(`Send ${sum}`, `转出 ${sum}`)}</button>
        </form>
        <a class="cancel" href="${href('/ledger')}">${t('Cancel', '取消')}</a>
      </main>`)
  }

  function remitted() {
    const title = t('Transfer complete', '转账成功')
    return page('bank', '/ledger', title, `
      <main class="sheet receipt">${check}<h1>${title}</h1>
        <p>${t('Practice transfers do not affect the renovation ledger.', '练习转账不会影响装修付款记录。')}</p>
        <a class="button" href="${href('/ledger')}">${bankLedger}</a>
      </main>`)
  }

  function ledger(statement: Statement) {
    const title = t('Transfer ledger', '转账记录')
    const debits = t('Debits', '扣款次数')
    const balance = t('Balance', '余额')
    const opening = money(statement.openingBalance)
    return page('tools', '/ledger', title, `
      <main class="sheet">
        <div class="toolbar">
          <h1>${title}</h1>
          <a href="${href('/ledger')}">${t('Refresh', '刷新')}</a>
        </div>
        <p>${t(`Opening balance after the deposit: ${opening}.`, `支付定金后，期初余额为 ${opening}。`)}</p>
        ${details([
          [t('Transfer requests', '转账请求次数'), String(statement.requestCount)],
          [debits, String(statement.debitCount)],
          [balance, money(statement.balance)],
        ])}
        ${statement.attempts.length ? `
          <table>
            <caption>${t('Individual payment attempts', '每笔付款记录')}</caption>
            <thead><tr><th>${t('Attempt', '序号')}</th><th>${t('Requests', '请求次数')}</th><th>${debits}</th><th>${balance}</th></tr></thead>
            <tbody>${statement.attempts.map((attempt, i) => `
              <tr><th scope="row">${i + 1}</th><td>${attempt.requestCount}</td>
              <td>${attempt.debitCount}</td><td>${money(attempt.balance)}</td></tr>`).join('')}
            </tbody>
          </table>` : `<p>${t('No payment reviews yet.', '尚无付款记录。')}</p>`}
        <form method="post" action="${href('/reset')}"><button type="submit">${t('Reset ledger', '重置记录')}</button></form>
        <p>${t('This also clears deposit receipts. Extension memory is separate.', '重置也会清除定金收据。扩展程序的记忆需另行清除。')}</p>
        <h2>${t('Start an agreement', '选择装修合约')}</h2>
        ${[oak, oaks].map(b => `<a class="business" href="${href(`/?uen=${b.uen}`)}">${b.name} · ${b.uen}</a>`).join('')}
        <a class="business" href="${href(kitchenFolder)}">${t('Kitchen bills', '厨房账单')}</a>
        <h2>${t('Practice transfers', '练习转账')}</h2>
        <p>${t('These examples are separate from the renovation ledger.', '这些练习不会影响装修付款记录。')}</p>
        <a class="business" href="${href('/market/buy')}">${t('Buy a bicycle', '买自行车')}</a>
        <a class="business" href="${href('/market/sell')}">${t('Sell a bicycle', '卖自行车')}</a>
        <a class="business" href="${href('/appliances')}">${t('Appliance order', '电器订单')}</a>
      </main>`)
  }

  function problem(status: number) {
    const title = status === 409
      ? t('Insufficient funds', '余额不足')
      : t('This page is no longer available', '此页面已失效')
    return page('tools', '/ledger', title, `
      <main class="sheet">
        <h1>${title}</h1>
        <p>${t('Check the bank ledger before starting again.', '请先查看银行记录，再重新开始。')}</p>
        <a class="button" href="${href('/ledger')}">${bankLedger}</a>
        <a class="business" href="${href('/')}">${t('Start again', '重新开始')}</a>
      </main>`)
  }

  return { agreement, receipt, invoice, kitchenBills, review, success, market, order, remit, remitted, ledger, problem, url: (path: string) => localize(path, zh) }
}
