import type { Node, Edge } from '../freeflow/types'
export type BlockKind =
  | 'initial'
  | 'transform'
  | 'join'
  | 'branch'
  | 'output'
  | 'text'
  | 'generateText'
  | 'generateImage'
  | 'trigger'
export type BlockData = {
  label: string
  kind: BlockKind
  value: string
  locked: boolean
  model: string
  temperature: number
  size: string
  transform: 'uppercase' | 'lowercase' | 'trim'
  condition: string
}
export type Block = Node<BlockData, 'block'>
export const blockLabels: Record<BlockKind, string> = {
  initial: 'Start',
  transform: 'Transform',
  join: 'Join',
  branch: 'Branch',
  output: 'Output',
  text: 'Text Input',
  generateText: 'Generate Text',
  generateImage: 'Generate Image',
  trigger: 'Workflow Trigger',
}
export function makeBlock(
  id: string,
  kind: BlockKind,
  x: number,
  y: number,
  value = '',
): Block {
  const height = {
    initial: 148,
    transform: 168,
    join: 145,
    branch: 170,
    output: 130,
    text: 182,
    generateText: 285,
    generateImage: 300,
    trigger: 100,
  }[kind]
  return {
    id,
    type: 'block',
    position: { x, y },
    width: 230,
    height,
    data: {
      label: blockLabels[kind],
      kind,
      value,
      locked: false,
      model: '',
      temperature: 1,
      size: '256x256',
      condition: 'release',
      transform: 'uppercase',
    },
  }
}
export function template(mode: 'workflow' | 'ai'): {
  nodes: Block[]
  edges: Edge[]
} {
  const connect = (
    source: string,
    target: string,
    sourceHandle: string,
    targetHandle: string,
  ): Edge => ({
    id: source + '-' + target,
    source,
    target,
    sourceHandle,
    targetHandle,
  })
  if (mode === 'ai') {
    const instructions = makeBlock(
      'instructions',
      'text',
      0,
      0,
      'Write a single field guide caption describing the subject, its habitat and the light. Use concrete visual details.',
    )
    instructions.data.label = 'Caption rules'
    const topic = makeBlock(
      'topic',
      'text',
      0,
      290,
      'A grey heron fishing in the reed beds at dawn.',
    )
    topic.data.label = 'Field notes'
    const caption = makeBlock('field-caption', 'output', 372, 410)
    caption.data.label = 'Field guide caption'
    return {
      nodes: [
        instructions,
        topic,
        makeBlock('text-model', 'generateText', 372, 44),
        makeBlock('image-model', 'generateImage', 775, 146),
        caption,
      ],
      edges: [
        connect('instructions', 'text-model', 'text-output', 'text-system'),
        connect('topic', 'text-model', 'text-output', 'text-prompt'),
        connect('text-model', 'field-caption', 'text-output', 'input'),
        connect('text-model', 'image-model', 'text-output', 'text-prompt'),
      ],
    }
  }
  return {
    nodes: [
      makeBlock('start', 'initial', 180, 0, 'Product release'),
      makeBlock('decision', 'branch', 180, 245),
      makeBlock('transform', 'transform', 0, 515),
      makeBlock('accepted', 'output', 0, 785),
      makeBlock('other', 'output', 360, 515),
    ],
    edges: [
      connect('start', 'decision', 'result', 'input'),
      connect('decision', 'transform', 'true', 'input'),
      connect('decision', 'other', 'false', 'input'),
      connect('transform', 'accepted', 'result', 'input'),
    ],
  }
}
