import '@fontsource-variable/overpass'
import { lazy, Suspense } from 'react'
import { createRoot } from 'react-dom/client'
import { useMode } from './game/mode'
import { App } from './ui/App'
import './ui/app.css'

// The game loads only when someone plays it.
const Game = lazy(() => import('./game/Game').then((m) => ({ default: m.Game })))

function Page() {
  return useMode((m) => m.game) ? <Suspense fallback={<main><div className="stage"><div className="notice" role="status">Loading the game…</div></div></main>}><Game /></Suspense> : <App />
}

createRoot(document.getElementById('root')!).render(<Page />)
