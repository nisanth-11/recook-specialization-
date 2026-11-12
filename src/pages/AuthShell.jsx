import { Link } from 'react-router-dom'
import Logo from '../components/Logo'

export default function AuthShell({ title, subtitle, children, footer }) {
  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      <div className="hidden flex-col justify-between bg-leaf-900 p-10 lg:flex">
        <Link to="/">
          <Logo light />
        </Link>
        <div>
          <p className="font-display text-4xl font-extrabold leading-tight text-cream">
            “The greenest meal is the one made from food you already bought.”
          </p>
          <p className="mt-4 text-leaf-100">Track it. Get reminded. Cook it before it spoils.</p>
        </div>
        <p className="text-sm text-leaf-300">Supporting UN SDG 12.3: halve consumer food waste by 2030</p>
      </div>
      <div className="flex flex-col px-4 py-6 sm:px-8">
        <Link to="/" className="lg:hidden">
          <Logo />
        </Link>
        <div className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center py-10">
          <h1 className="text-3xl font-extrabold text-leaf-900">{title}</h1>
          {subtitle && <p className="mt-2 text-sm text-ink-soft">{subtitle}</p>}
          <div className="mt-8">{children}</div>
          {footer && <div className="mt-6 text-center text-sm text-ink-soft">{footer}</div>}
        </div>
      </div>
    </div>
  )
}
