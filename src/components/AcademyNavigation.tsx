import { useState } from 'react';
import { BookOpen, ChevronDown, Crown, GraduationCap, Home, Library, Menu, Monitor, X, Clock3 } from 'lucide-react';
import './academy-navigation.css';

const ebookCategories = [
  ['All Ebooks', '/ebooks'],
  ['Mathematics', '/ebooks?subject=mathematics'],
  ['Biology', '/ebooks?subject=biology'],
  ['Chemistry', '/ebooks?subject=chemistry'],
  ['Physics', '/ebooks?subject=physics'],
  ['Government', '/ebooks?subject=government'],
  ['Economics', '/ebooks?subject=economics'],
  ['Literature in English', '/ebooks?subject=literature'],
  ['Use of English', '/ebooks?subject=english'],
  ['CRS & Other Subjects', '/ebooks?subject=other'],
  ['My Ebook Library', '/my-library'],
];

export default function AcademyNavigation() {
  const [open, setOpen] = useState(false);
  return (
    <header className="academy-nav">
      <a className="academy-nav-brand" href="/cbt" aria-label="EDUKEN Academy home">
        <span className="academy-nav-mark">E</span>
        <span><strong>EDUKEN ACADEMY</strong><small>Learn • Practise • Excel</small></span>
      </a>
      <nav className="academy-nav-desktop" aria-label="Academy navigation">
        <a href="/cbt"><Monitor size={16}/> CBT Dashboard</a>
        <a href="/my-eduken"><GraduationCap size={16}/> My Learning</a>
        <a href="/my-library#premium-membership"><Crown size={16}/> Premium</a>
        <details className="academy-ebook-menu">
          <summary><BookOpen size={16}/> Ebook Library <ChevronDown size={15}/></summary>
          <div className="academy-ebook-dropdown">{ebookCategories.map(([label, href]) => <a key={label} href={href}>{label}</a>)}</div>
        </details>
        <a href="/"><Home size={16}/> Back to EDUKEN CONSULT</a>
      </nav>
      <button className="academy-nav-toggle" type="button" aria-expanded={open} aria-label={open ? 'Close Academy menu' : 'Open Academy menu'} onClick={() => setOpen(!open)}>{open ? <X/> : <Menu/>}</button>
      {open && <nav className="academy-nav-mobile" aria-label="Mobile Academy navigation">
        <a href="/cbt" onClick={() => setOpen(false)}>CBT Dashboard</a>
        <a href="/my-eduken" onClick={() => setOpen(false)}>My Learning & Results</a>
        <a href="/my-library#premium-membership" onClick={() => setOpen(false)}>Premium Membership & Benefits</a>
        <div className="academy-nav-coming-soon" aria-label="Coming soon features">
          <strong>More student tools</strong>
          {['Performance History', 'Bookmarks & Saved Questions', 'Leaderboard & Achievements', 'Certificates', 'Personalised Study Resources', 'School Partnerships', 'Account Settings'].map(label => (
            <span key={label}><span>{label}</span><small><Clock3 size={12}/> Coming soon</small></span>
          ))}
        </div>
        <details>
          <summary><Library size={16}/> Ebook Library <ChevronDown size={15}/></summary>
          {ebookCategories.map(([label, href]) => <a key={label} href={href} onClick={() => setOpen(false)}>{label}</a>)}
        </details>
        <a href="/" onClick={() => setOpen(false)}>Back to EDUKEN CONSULT</a>
      </nav>}
    </header>
  );
}
