import { useState } from 'react';
import { auth } from '../lib/api';
import { ArrowLeft, Award, BookOpen, Bookmark, BarChart3, ChevronRight, Clock3, Crown, Flame, GraduationCap, HelpCircle, Home, Library, LogOut, Menu, Settings, ShieldCheck, Trophy, X } from 'lucide-react';
import './academy-navigation.css';

type MenuItem = { label: string; href?: string; icon: typeof Home; status?: string; action?: 'logout' };

const groups: Array<{ title: string; items: MenuItem[] }> = [
  { title: 'EXAMINATION', items: [
    { label: 'CBT Dashboard', href: '/cbt', icon: Home },
    { label: 'Subject Practice', href: '/cbt#cbt-practice', icon: BookOpen },
    { label: 'Full Mock Examination', href: '/cbt#cbt-mock', icon: Clock3 },
    { label: 'Daily Free Practice', href: '/cbt#cbt-daily-practice', icon: Flame },
  ]},
  { title: 'MY LEARNING', items: [
    { label: 'My Performance & History', href: '/cbt#student-arena-title', icon: BarChart3 },
    { label: 'Mistake Notebook', href: '/cbt#student-mistake-notebook-title', icon: Bookmark },
    { label: 'Leaderboard', href: '/cbt/leaderboard', icon: Trophy },
    { label: 'Certificates & Achievements', href: '/cbt/leaderboard#student-certificates-access', icon: Award },
    { label: 'Saved Questions', icon: Bookmark, status: 'Coming Soon' },
    { label: 'Weekly Challenges', icon: Flame, status: 'Coming Soon' },
  ]},
  { title: 'RESOURCES & OPPORTUNITIES', items: [
    { label: 'Guides & Revision Resources', href: '/guides-resources', icon: BookOpen },
    { label: 'School Partnerships', href: '/school-partnerships', icon: GraduationCap },
    { label: 'Prescribed Reading Text', href: '/cbt#cbt-prescribed-reading', icon: Library, status: 'Coming Soon' },
    { label: 'Ebook Library', href: '/ebooks', icon: Library, status: 'Coming Soon' },
    { label: 'My Ebook Library', href: '/my-library', icon: Library, status: 'Coming Soon' },
    { label: 'Premium Membership & Benefits', href: '/my-library#premium-membership', icon: Crown, status: 'Coming Soon' },
  ]},
  { title: 'ACCOUNT', items: [
    { label: 'Account & Student Profile', href: '/my-eduken', icon: Settings },
    { label: 'Help & Support', href: '/#contact', icon: HelpCircle },
    { label: 'Back to EDUKEN CONSULT', href: '/', icon: ArrowLeft },
    { label: 'Log Out', icon: LogOut, action: 'logout' },
  ]},
];

export default function AcademyNavigation() {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);

  return (
    <header className="academy-nav">
      <a className="academy-nav-brand" href="/cbt" aria-label="EDUKEN CBT dashboard">
        <span className="academy-nav-mark">E</span>
        <span><strong>EDUKEN CBT</strong><small>Learn • Practise • Excel</small></span>
      </a>
      <div className="academy-nav-context"><ShieldCheck size={15}/> Student learning portal</div>
      <button className="academy-nav-toggle" type="button" aria-expanded={open} aria-controls="academy-navigation-drawer" aria-label={open ? 'Close student menu' : 'Open student menu'} onClick={() => setOpen(value => !value)}>
        {open ? <X size={21}/> : <Menu size={21}/>}<span>Menu</span>
      </button>
      {open ? <>
        <button className="academy-nav-backdrop" type="button" aria-label="Close student menu" onClick={close}/>
        <aside className="academy-nav-drawer" id="academy-navigation-drawer" role="dialog" aria-modal="true" aria-label="EDUKEN student navigation">
          <div className="academy-nav-drawer-head">
            <div className="academy-nav-drawer-brand"><span className="academy-nav-mark">E</span><span><strong>EDUKEN CBT</strong><small>Student navigation</small></span></div>
            <button type="button" className="academy-nav-close" onClick={close} aria-label="Close menu"><X size={20}/></button>
          </div>
          <nav className="academy-nav-drawer-content" aria-label="Student menu">
            {groups.map(group => <section className="academy-nav-group" key={group.title}>
              <h2>{group.title}</h2>
              {group.items.map(item => {
                const Icon = item.icon;
                if (item.status) return (
                  <div className="academy-nav-item is-unavailable" key={item.label} aria-disabled="true">
                    <Icon size={17}/><span>{item.label}</span><small>{item.status}</small>
                  </div>
                );
                if (item.action === 'logout') return auth.isSignedIn() ? (
                  <button className="academy-nav-item academy-nav-logout" key={item.label} type="button" onClick={async () => { await auth.signOut(); close(); window.location.assign('/cbt'); }}>
                    <Icon size={17}/><span>{item.label}</span><ChevronRight size={15}/>
                  </button>
                ) : null;
                return (
                  <a className="academy-nav-item" key={item.label} href={item.href} onClick={close}>
                    <Icon size={17}/><span>{item.label}</span><ChevronRight size={15}/>
                  </a>
                );
              })}
            </section>)}
          </nav>
          <div className="academy-nav-drawer-foot">Features marked Coming Soon are not yet available. They will be activated only after testing.</div>
        </aside>
      </> : null}
    </header>
  );
}
