import { Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { useAuth } from './lib/auth'
import Layout from './components/Layout'
import Landing from './pages/Landing'
import Login from './pages/Login'
import Register from './pages/Register'
import Home from './pages/Home'
import Inventory from './pages/Inventory'
import Scan from './pages/Scan'
import Recipes from './pages/Recipes'
import RecipeDetail from './pages/RecipeDetail'
import Impact from './pages/Impact'
import Shopping from './pages/Shopping'
import Profile from './pages/Profile'
import Admin from './pages/Admin'
import NotFound from './pages/NotFound'

function Protected({ children, admin = false }) {
  const { user } = useAuth()
  const loc = useLocation()
  if (user === undefined) return <div className="grid min-h-screen place-items-center text-ink-faint">Loading…</div>
  if (!user) return <Navigate to="/login" replace state={{ from: loc.pathname }} />
  if (admin && user.role !== 'admin') return <Navigate to="/app" replace />
  return children
}

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Landing />} />
      <Route path="/login" element={<Login />} />
      <Route path="/register" element={<Register />} />
      <Route
        path="/app"
        element={
          <Protected>
            <Layout />
          </Protected>
        }
      >
        <Route index element={<Home />} />
        <Route path="inventory" element={<Inventory />} />
        <Route path="scan" element={<Scan />} />
        <Route path="recipes" element={<Recipes />} />
        <Route path="recipes/:id" element={<RecipeDetail />} />
        <Route path="impact" element={<Impact />} />
        <Route path="shopping" element={<Shopping />} />
        <Route path="profile" element={<Profile />} />
        <Route
          path="admin"
          element={
            <Protected admin>
              <Admin />
            </Protected>
          }
        />
      </Route>
      <Route path="*" element={<NotFound />} />
    </Routes>
  )
}
