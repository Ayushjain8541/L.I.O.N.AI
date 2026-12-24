// Build-time setting only. The page and submitted messages have no say over
// which evidence service the extension contacts.
const origin = import.meta.env.WXT_TRUTHGUARD_ORIGIN;
export const guidanceService = origin ? new URL(origin) : undefined;
