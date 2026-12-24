// Singapore domestic calls only. Recheck displayed numbers AND dial strings
// against the linked official directory before moving the review date.
export const checked = "2026-12-24";

export function contactsCurrent() {
  const age = Date.now() - Date.parse(`${checked}T00:00:00+08:00`);
  return age >= 0 && age < 90 * 86_400_000;
}

export const bankDirectory = "https://www.scamshield.gov.sg/bank-s-anti-scam-hotline/";
export const sources = {
  recovery: "https://www.scamshield.gov.sg/i-have-been-scammed/",
  helpline: "https://www.scamshield.gov.sg/check-for-scams/scamshield-helpline/",
  evidence: "https://www.scamshield.gov.sg/important-information-for-police-report/",
  device: "https://www.scamshield.gov.sg/installed-a-malicious-app/",
  accounts: "https://www.scamshield.gov.sg/i-want-protection-from-scams/more-ways-to-protect-yourself/protect-your-online-accounts/",
  police: "https://www.police.gov.sg/e-services/lodge-police-report",
};

export const hotlines = [
  ["DBS / POSB", "1800 339 6963"],
  ["OCBC", "6363 3333"],
  ["UOB", "6255 0160"],
  ["Citibank", "6337 5519"],
  ["CIMB", "6333 7777"],
  ["HSBC", "1800 472 2669"],
  ["Maybank", "1800 629 2265"],
  ["Standard Chartered", "6747 7000"],
] as const;
