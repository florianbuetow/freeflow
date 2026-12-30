import type { IconName } from './Icon'
export const palette: {
  kind: string
  label: string
  description: string
  color: string
  icon: IconName
}[] = [
  {
    kind: 'input',
    label: 'Input',
    description: 'Start a workflow',
    color: '#9c76ce',
    icon: 'bolt',
  },
  {
    kind: 'process',
    label: 'Process',
    description: 'Perform a task',
    color: '#5785bd',
    icon: 'box',
  },
  {
    kind: 'decision',
    label: 'Decision',
    description: 'Branch the flow',
    color: '#c49540',
    icon: 'diamond',
  },
  {
    kind: 'output',
    label: 'Output',
    description: 'Deliver a result',
    color: '#548d73',
    icon: 'flag',
  },
  {
    kind: 'note',
    label: 'Note',
    description: 'Annotate the canvas',
    color: '#b98663',
    icon: 'note',
  },
]
