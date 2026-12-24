export const oak = { name: 'Kampong Oak Interiors Pte Ltd', uen: '202698412K' }
export const oaks = { name: 'Kampong Oaks Interiors Pte Ltd', uen: '202698421K' }
export type Business = typeof oak

export const deposit = 4_600
export const amount = 18_400

// Public remittance references, distinct from the bank's private form tokens.
export const records = {
  instalment: { title: 'Handover certificate · 交接单', payment: 'PM-845201', invoice: 'INV-2607-02' },
  order: { title: 'Appliance delivery note · 电器送货单', payment: 'PM-137420', invoice: 'INV-2607-03' },
}
