import { Link } from 'react-router-dom'
import Logo from '../components/Logo'

export default function NotFound() {
  return (
    <div className="grid min-h-screen place-items-center px-4 text-center">
      <div>
        <Logo />
        <h1 className="mt-8 text-5xl font-extrabold text-leaf-900">404</h1>
        <p className="mt-2 text-ink-soft">This page went off before we could use it.</p>
        <Link to="/" className="btn-primary mt-6">Back home</Link>
      </div>
    </div>
  )
}
