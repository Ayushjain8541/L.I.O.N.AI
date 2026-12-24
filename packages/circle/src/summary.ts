export type AlertKind = 'cancelled' | 'urgent'
export type Delivery = 'unknown' | 'email' | 'push' | 'failed'

export function deliveryText(status: Delivery, zh: boolean) {
  if (status === 'failed') return zh
    ? '提醒未能发出。请直接致电。'
    : 'Alert failed. Call directly.'
  if (status === 'unknown') return zh
    ? '无法确认是否已发出提醒。请直接致电。'
    : 'Couldn’t confirm the alert. Call directly.'
  const sent = status === 'push'
    ? (zh ? '已发出推送通知。' : 'Sent by push notification.')
    : (zh ? '已发出电邮。' : 'Sent by email.')
  return sent + (zh ? '请在信任圈查看对方是否已确认。' : ' Check Trusted Circle for acknowledgement.')
}

export function summary(kind: AlertKind, zh: boolean) {
  if (kind === 'cancelled') return zh
    ? '这笔转账的收款公司与原定的不同。已停止付款，款项没有汇出。请马上来电。'
    : 'A transfer was going to a different company. Payment stopped. No money was sent. Please call now.'
  return zh
    ? '我可能被骗了，急需帮助。损失情况还不清楚。请马上来电。'
    : 'I may have been scammed and need urgent help. Any loss is unknown. Please call now.'
}
