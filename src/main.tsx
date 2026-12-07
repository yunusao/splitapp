import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/geist'
import '@fontsource-variable/geist-mono'
import './index.css'
import { MotionConfig } from 'motion/react'
import App from './App.tsx'

// iOS Safari only applies :active press states when the page listens for touches
document.addEventListener('touchstart', () => {}, { passive: true })

// Scroll edge effect: floating chrome gets its material only once content scrolls beneath it
const onScroll = () => document.documentElement.toggleAttribute('data-scrolled', window.scrollY > 2)
window.addEventListener('scroll', onScroll, { passive: true })
onScroll()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <MotionConfig reducedMotion="user">
      <App />
    </MotionConfig>
  </StrictMode>,
)
