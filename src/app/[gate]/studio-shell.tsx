"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useRef } from "react";
import {
  AddressBook,
  ArrowSquareOut,
  Briefcase,
  CalendarDots,
  CaretUp,
  ChartBar,
  ChatCircle,
  Clock,
  FileText,
  GearSix,
  House,
  Images,
  Kanban,
  List,
  MagnifyingGlass,
  Phone,
  Plus,
  Receipt,
  SignOut,
  UserCircle,
  UserFocus,
  UsersThree,
  Wallet,
  X,
  type Icon,
} from "@phosphor-icons/react";

type Item = { href: string; label: string; icon: Icon; admin?: true; also?: string };
type Who = { base: string; name: string; admin: boolean; waiting: number };

const DASHBOARD: Item = { href: "/dashboard", label: "Dashboard", icon: House };
const INBOX: Item = { href: "/inbox", label: "Inbox", icon: ChatCircle };
const DEALS: Item = { href: "/deals", label: "Deals", icon: Kanban };
const PROJECTS: Item = { href: "/projects", label: "Projects", icon: Briefcase };

const GROUPS: { title?: string; items: Item[] }[] = [
  { items: [DASHBOARD, INBOX] },
  {
    title: "Win work",
    items: [
      DEALS,
      { href: "/clients", label: "Clients", icon: AddressBook },
      { href: "/documents", label: "Proposals and contracts", icon: FileText, also: "/offer" },
      { href: "/bookings", label: "Bookings", icon: Phone },
      { href: "/scout", label: "Lead finder", icon: UserFocus },
    ],
  },
  {
    title: "Do the work",
    items: [
      PROJECTS,
      { href: "/time", label: "Time", icon: Clock },
      { href: "/client-content", label: "Client content", icon: Images },
      { href: "/content", label: "Our own posts", icon: CalendarDots },
    ],
  },
  {
    title: "Get paid",
    items: [
      { href: "/invoices", label: "Invoices", icon: Receipt, admin: true, also: "/monthly" },
      { href: "/expenses", label: "Expenses", icon: Wallet, admin: true },
      { href: "/reports", label: "Reports", icon: ChartBar, admin: true },
    ],
  },
];

const MANAGE: Item[] = [
  { href: "/team", label: "Team", icon: UsersThree, admin: true },
  { href: "/settings", label: "Settings", icon: GearSix, admin: true },
  { href: "/account", label: "My account", icon: UserCircle },
];
const CREATE: { href: string; label: string; admin?: true }[] = [
  { href: "/deals/new", label: "New deal" },
  { href: "/clients/new", label: "New client" },
  { href: "/projects/new", label: "New project" },
  { href: "/invoices/new", label: "New invoice", admin: true },
];

const ROW = "flex h-11 items-center lg:h-8 gap-3 rounded-xl px-3 text-[15px] font-semibold transition-colors";

function Menu({ base, name, admin, waiting, path, onNavigate }: Who & { path: string; onNavigate?: () => void }) {
  const mine = <T extends { admin?: true }>(list: T[]) => list.filter((i) => admin || !i.admin);
  const row = (it: Item) => {
    const on = path === base + it.href || path.startsWith(`${base}${it.href}/`) || path === base + it.also;
    return (
      <li key={it.href}>
        <Link
          href={base + it.href}
          onClick={onNavigate}
          aria-current={on ? "page" : undefined}
          className={`${ROW} ${on ? "bg-[var(--fg)] text-[var(--bg)]" : "hover:bg-[rgba(21,19,15,0.07)]"}`}
        >
          <it.icon size={20} weight={on ? "fill" : "regular"} />
          {it.label}
          {it === INBOX && waiting > 0 && (
            <span className="ml-auto rounded-full bg-[#b3321d] px-2 text-[13px] leading-6 text-white" aria-label={`${waiting} waiting for a reply`}>{waiting}</span>
          )}
        </Link>
      </li>
    );
  };
  return (
    <div className="flex min-h-full flex-col gap-4 p-4">
      <div className="relative flex gap-2">
      <form action={`${base}/clients`} role="search" className="relative min-w-0 flex-1">
        <MagnifyingGlass size={18} className="pointer-events-none absolute left-3 top-3.5" />
        <input
          type="search"
          name="q"
          aria-label="Find a client"
          placeholder="Clients"
          className="h-11 w-full rounded-xl border hairline bg-white pl-10 pr-3 text-[15px] outline-none placeholder:text-[var(--fg-muted)] focus:border-[var(--fg)]"
        />
      </form>
      <details className="group" key={path}>
        <summary className="flex h-11 cursor-pointer list-none items-center justify-center gap-1.5 rounded-xl bg-[var(--gold)] px-3 text-[15px] font-semibold text-white [&::-webkit-details-marker]:hidden">
          <Plus size={18} weight="bold" />
          New
        </summary>
        <ul className="absolute inset-x-0 top-12 z-10 rounded-xl border hairline bg-white p-1.5 shadow-lg">
          {mine(CREATE).map((c) => (
            <li key={c.href}>
              <Link href={base + c.href} onClick={onNavigate} className={`${ROW} hover:bg-[rgba(21,19,15,0.07)]`}>
                {c.label}
              </Link>
            </li>
          ))}
        </ul>
      </details>
      </div>
      <nav aria-label="Studio" className="flex flex-col gap-3">
        {GROUPS.filter((g) => mine(g.items).length > 0).map((g, i) => (
          <div key={g.title ?? i}>
            {g.title && <p className="mb-1 px-3 text-[13px] font-semibold text-[var(--fg-muted)]">{g.title}</p>}
            <ul className="space-y-0.5">{mine(g.items).map(row)}</ul>
          </div>
        ))}
      </nav>
      <details key={`me${path}`} className="group relative mt-auto border-t hairline pt-3">
        <summary className={`${ROW} cursor-pointer list-none [&::-webkit-details-marker]:hidden ${mine(MANAGE).some((i) => path.startsWith(base + i.href)) ? "bg-[var(--fg)] text-[var(--bg)]" : "hover:bg-[rgba(21,19,15,0.07)]"}`}>
          <UserCircle size={20} />
          <span className="min-w-0 flex-1 truncate">{name}</span>
          <CaretUp size={16} weight="bold" className="group-open:rotate-180" />
        </summary>
        <ul className="absolute inset-x-0 bottom-full z-10 space-y-0.5 rounded-xl border hairline bg-white p-1.5 shadow-lg">
          {mine(MANAGE).map(row)}
          <li>
            <a href="/" target="_blank" rel="noopener" className={`${ROW} hover:bg-[rgba(21,19,15,0.07)]`}>
              <ArrowSquareOut size={20} />
              Website
            </a>
          </li>
          <li>
            <form action={`${base}/logout`} method="post">
              <button type="submit" className={`${ROW} w-full cursor-pointer hover:bg-[rgba(21,19,15,0.07)]`}>
                <SignOut size={20} />
                Log out
              </button>
            </form>
          </li>
        </ul>
      </details>
    </div>
  );
}

/** Navigation around every signed-in studio screen: a sidebar on desktop, tabs and a drawer on phones. */
export function StudioShell({ children, ...who }: Who & { children: React.ReactNode }) {
  const { base } = who;
  const path = usePathname();
  const drawer = useRef<HTMLDialogElement>(null);
  if (path.endsWith("/print")) return children;
  const tabs = [DASHBOARD, INBOX, DEALS, PROJECTS];
  const close = () => drawer.current?.close();
  const logo = (
    <Link href={`${base}/dashboard`} aria-label="Studio dashboard" className="inline-flex">
      <Image src="/brand/logo-ink.png" alt="AceVolumes" width={62} height={41} priority />
    </Link>
  );

  return (
    <div className="min-h-[100dvh] lg:pl-64">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col overflow-y-auto border-r hairline [scrollbar-width:thin] bg-[var(--bg-2)] lg:flex">
        <div className="px-6 pt-5">{logo}</div>
        <div className="flex-1">
          <Menu {...who} path={path} />
        </div>
      </aside>

      <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b hairline bg-[var(--bg)] px-4 lg:hidden">
        {logo}
        <button
          type="button"
          onClick={() => drawer.current?.showModal()}
          className="inline-flex h-11 cursor-pointer items-center gap-2 rounded-xl border hairline px-4 text-[15px] font-semibold"
        >
          <List size={20} weight="bold" />
          Menu
        </button>
      </header>
      <dialog
        ref={drawer}
        aria-label="Studio menu"
        onClick={(e) => e.target === e.currentTarget && close()}
        className="m-0 ml-auto h-[100dvh] max-h-none w-[min(86vw,20rem)] bg-[var(--bg-2)] p-0 text-[var(--fg)] backdrop:bg-[rgba(21,19,15,0.5)]"
      >
        <div className="flex h-16 items-center justify-end px-4">
          <button
            type="button"
            onClick={close}
            aria-label="Close menu"
            className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-xl border hairline bg-white"
          >
            <X size={18} weight="bold" />
          </button>
        </div>
        <div className="h-[calc(100dvh-4rem)] overflow-y-auto">
          <Menu {...who} path={path} onNavigate={close} />
        </div>
      </dialog>

      <main className="pb-24 lg:pb-10">{children}</main>

      <nav aria-label="Quick tabs" className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-4 border-t hairline bg-[var(--bg)] lg:hidden">
        {tabs.map((t) => {
          const on = path.startsWith(base + t.href);
          return (
            <Link
              key={t.href}
              href={base + t.href}
              aria-current={on ? "page" : undefined}
              className={`flex h-16 flex-col items-center justify-center gap-1 text-[13px] font-semibold ${on ? "text-[var(--gold)]" : ""}`}
            >
              <t.icon size={22} weight={on ? "fill" : "regular"} />
              {t.label}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
