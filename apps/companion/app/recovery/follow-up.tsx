import { BookOpen, ChevronDown, ExternalLink, FileText, HeartHandshake, LockKeyhole, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { checked, sources } from "./singapore";
import type { Copy } from "./copy";

function More({ title, icon: Icon, children }: { title: string; icon: LucideIcon; children: ReactNode }) {
  return (
    <details className="group border-b border-border">
      <summary className="flex min-h-16 cursor-pointer items-center gap-3 py-3 font-semibold hover:bg-accent">
        <Icon aria-hidden className="shrink-0 text-primary" />
        {title}
        <ChevronDown aria-hidden className="ml-auto shrink-0 group-open:rotate-180" />
      </summary>
      <div className="space-y-3 pb-5 text-muted sm:pl-9">{children}</div>
    </details>
  );
}

export function OfficialLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a
      className="inline-flex min-h-12 items-center gap-2 font-semibold text-primary underline underline-offset-4"
      href={href}
      rel="noreferrer"
    >
      {children}<ExternalLink size={18} className="shrink-0" aria-hidden />
    </a>
  );
}

export function ReviewDate({ text }: { text: Copy }) {
  return (
    <span>
      {text.checked} <time dateTime={checked}>{new Date(checked).toLocaleDateString(text.locale, {
        dateStyle: "medium", timeZone: "Asia/Singapore",
      })}</time>
    </span>
  );
}

export function FollowUp({ text, showAccounts }: { text: Copy; showAccounts: boolean }) {
  return (
    <section className="mt-8 lg:mt-0">
      <h2 className="mb-3 text-2xl font-bold">{text.next}</h2>
      <More icon={FileText} title={text.report}>
        <p>{text.evidence}</p>
        <p>{text.inPerson}</p>
        <OfficialLink href={sources.police}>{text.online}</OfficialLink>
      </More>
      {showAccounts && (
        <More icon={LockKeyhole} title={text.secure}>
          <p>{text.password}</p>
          <p>{text.recovery}</p>
        </More>
      )}
      <More icon={HeartHandshake} title={text.trust}>
        <p>{text.support}</p>
        <a className="inline-flex min-h-12 items-center font-semibold text-primary underline underline-offset-4"
          href={text.locale === "zh-Hans" ? "/circle#zh-Hans" : "/circle#en"} rel="noreferrer">
          {text.locale === "zh-Hans" ? "打开信任圈" : "Open Trusted Circle"}
        </a>
      </More>
      <More icon={BookOpen} title={text.sources}>
        <ReviewDate text={text} />
        <ul>
          <li><OfficialLink href={sources.recovery}>{text.links.recovery}</OfficialLink></li>
          <li><OfficialLink href={sources.evidence}>{text.links.evidence}</OfficialLink></li>
          <li><OfficialLink href={sources.accounts}>{text.links.accounts}</OfficialLink></li>
          <li><OfficialLink href={sources.device}>{text.links.device}</OfficialLink></li>
          <li><OfficialLink href={sources.police}>{text.links.police}</OfficialLink></li>
        </ul>
      </More>
    </section>
  );
}
