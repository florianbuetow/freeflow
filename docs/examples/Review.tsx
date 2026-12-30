import { FlowStudio } from 'freeflow/flow-studio'
import 'freeflow/style.css'

export function Review() {
  return (
    <div style={{ height: 800 }}>
      <FlowStudio.Root persistence="none" />
    </div>
  )
}
