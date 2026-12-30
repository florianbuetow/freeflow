import { useEffect } from 'react'
import { FlowStudio } from './index'
import './styles/base.css'
import './styles/theme.css'

export default function FlowStudioPage() {
  useEffect(() => {
    document.title = 'Flow Studio · Freeflow'
  }, [])

  return (
    <main className="ff-fs-fullpage">
      <header className="ff-fs-fullpage-bar">
        <a className="ff-fs-fullpage-back" href="/">
          ← Back to Freeflow
        </a>
        <h1>Flow Studio</h1>
        <a className="ff-fs-fullpage-docs" href="/docs/flow-studio">
          Docs
        </a>
      </header>
      <div className="ff-fs-fullpage-stage">
        <FlowStudio.Root persistence="localStorage" />
      </div>
    </main>
  )
}
