export default function Logo({ className = '', light = false }) {
  return (
    <span className={`inline-flex items-center gap-2 font-display text-xl font-extrabold tracking-tight ${light ? 'text-cream' : 'text-leaf-900'} ${className}`}>
      <svg viewBox="0 0 32 32" className="h-8 w-8 shrink-0" aria-hidden="true">
        <rect width="32" height="32" rx="9" fill={light ? '#FBF8F1' : '#245A33'} />
        <path d="M9 20c0-6 4-10 13-11-1 8-5 13-11 13" fill="none" stroke={light ? '#245A33' : '#FBF8F1'} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M9 23c2-4 5-7 9-9" fill="none" stroke={light ? '#245A33' : '#FBF8F1'} strokeWidth="2.4" strokeLinecap="round" />
      </svg>
      ReCook
    </span>
  )
}
