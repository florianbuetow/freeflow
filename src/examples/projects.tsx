import type { ReactNode } from 'react'
import ConnectionPatterns from './ConnectionPatterns'
import EngineTreeExample from './EngineTreeExample'
import { ZoomableStage } from '../ui-showcase/ZoomableStage'
import VariantExamples from './VariantExamples'
import ComputingFlow from './ComputingFlow'
import ThemePlaygroundExample from './ThemePlaygroundExample'
import {
  ConnectionRuleExample,
  EdgeFeatureExample,
  FloatingEdgeExample,
} from './DistinctExamples'
import {
  CollisionExample,
  DragHandleExample,
  EdgeWorkbenchExample,
  EssentialsLabExample,
  FloatingIntersectionsExample,
  HierarchyPortsExample,
  MultiConnectionExample,
  RotatableNodeExample,
  StressTestExample,
  TemporaryEdgesExample,
} from './AdvancedExamples'
import {
  DatabaseSchemaExample,
  SlideshowExample,
  AnimatingEdgesExample,
  ProximityExample,
  ValidationExample,
  EdgeDropExample,
  DeleteMiddleExample,
  ContextualZoomExample,
  StylingExample,
  TestingExample,
} from './GraphExamples'

export type ExampleId =
  (typeof import('../export/downloadCatalog').exampleDownloads)[number]
type Demo = {
  id: ExampleId
  title: string
  category: string
  description: string
  render: () => ReactNode
}

export const demos: Demo[] = [
  {
    id: 'computing',
    title: 'Reactive Data Pipeline',
    category: 'Validation & Editing',
    description:
      'Edit either input or rewire a connection to change the result.',
    render: () => <ComputingFlow />,
  },
  {
    id: 'database',
    title: 'Schema Table Nodes',
    category: 'Nodes, Shapes & Containers',
    description: 'Explore table nodes, typed fields, and relationships.',
    render: () => <DatabaseSchemaExample />,
  },
  {
    id: 'slideshow',
    title: 'Slide Deck Flow',
    category: 'Canvas Basics & Themes',
    description: 'Use a flow-like sequence as a focused presentation.',
    render: () => (
      <ZoomableStage label="Slideshow stage">
        <SlideshowExample />
      </ZoomableStage>
    ),
  },
  {
    id: 'data-edges',
    title: 'Animated Data Links',
    category: 'Connections & Routing',
    description:
      'Animate a dashed edge, an SVG marker, or a node following a path.',
    render: () => <AnimatingEdgesExample />,
  },
  {
    id: 'proximity',
    title: 'Magnetic Auto-Connect',
    category: 'Validation & Editing',
    description:
      'Preview and create connections by dropping nodes near each other.',
    render: () => <ProximityExample />,
  },
  {
    id: 'validation',
    title: 'Graph Rule Validation',
    category: 'Validation & Editing',
    description: 'Prevent cycles, duplicates, and excessive fan-out.',
    render: () => <ValidationExample />,
  },
  {
    id: 'connection-limit',
    title: 'Port Capacity Limit',
    category: 'Validation & Editing',
    description:
      'Disable a handle after its outgoing connection limit is reached.',
    render: () => <ConnectionRuleExample mode="limit" />,
  },
  {
    id: 'prevent-cycles',
    title: 'Acyclic Graph Guard',
    category: 'Validation & Editing',
    description: 'Reject a connection when it would create a directed cycle.',
    render: () => <ConnectionRuleExample mode="cycles" />,
  },
  {
    id: 'target-validation',
    title: 'Target Compatibility Rules',
    category: 'Validation & Editing',
    description:
      'Accept connections only when the target satisfies the validation rule.',
    render: () => <ConnectionRuleExample mode="validation" />,
  },
  {
    id: 'edge-drop',
    title: 'Drop-to-Create Node',
    category: 'Nodes, Shapes & Containers',
    description: 'Create a destination when a connection ends in open space.',
    render: () => <EdgeDropExample />,
  },
  {
    id: 'delete-middle',
    title: 'Bridge on Node Removal',
    category: 'Nodes, Shapes & Containers',
    description: 'Remove a step while preserving the surrounding path.',
    render: () => <DeleteMiddleExample />,
  },
  {
    id: 'contextual-zoom',
    title: 'Semantic Level of Detail',
    category: 'Validation & Editing',
    description: 'Reveal richer node detail as the viewport gets closer.',
    render: () => <ContextualZoomExample />,
  },
  {
    id: 'styling',
    title: 'Token Theme Editor',
    category: 'Canvas Basics & Themes',
    description: 'Tune design tokens and preview a branded node system.',
    render: () => <StylingExample />,
  },
  {
    id: 'theme-playground',
    title: 'Theme Playground',
    category: 'Canvas Basics & Themes',
    description:
      'Switch live across 9 pluggable themes, edge styles, animations, and copyable CSS tokens.',
    render: () => <ThemePlaygroundExample />,
  },
  {
    id: 'testing',
    title: 'Graph Verification Lab',
    category: 'Validation & Editing',
    description: 'Run structural and accessibility checks against a graph.',
    render: () => <TestingExample />,
  },
  {
    id: 'essentials',
    title: 'Core Interactions Lab',
    category: 'Canvas Basics & Themes',
    description:
      'Exercise touch connections, resizing, node tools, updates, themes, and saved snapshots.',
    render: () => <EssentialsLabExample />,
  },
  {
    id: 'multi-connection',
    title: 'Batch Multi-Connect',
    category: 'Connections & Routing',
    description:
      'Drag connection previews from several selected sources at once.',
    render: () => (
      <ZoomableStage label="Multi connection line stage">
        <MultiConnectionExample />
      </ZoomableStage>
    ),
  },
  {
    id: 'floating-intersections',
    title: 'Boundary Links & Intersections',
    category: 'Connections & Routing',
    description:
      'Keep endpoints on node boundaries and detect path collisions.',
    render: () => (
      <ZoomableStage label="Floating intersections stage">
        <FloatingIntersectionsExample />
      </ZoomableStage>
    ),
  },
  {
    id: 'rotate',
    title: 'Free Rotation',
    category: 'Nodes, Shapes & Containers',
    description:
      'Move a node and rotate it around its center with pointer gestures.',
    render: () => (
      <ZoomableStage label="Rotatable node stage">
        <RotatableNodeExample />
      </ZoomableStage>
    ),
  },
  {
    id: 'stress',
    title: 'Large Graph Benchmark',
    category: 'Nodes, Shapes & Containers',
    description: 'Render and update hundreds of connected elements.',
    render: () => (
      <ZoomableStage label="Stress test stage">
        <StressTestExample />
      </ZoomableStage>
    ),
  },
  {
    id: 'temporary',
    title: 'Draft Preview Links',
    category: 'Connections & Routing',
    description:
      'Create ghost endpoints in empty space and promote them later.',
    render: () => (
      <ZoomableStage label="Temporary edges stage">
        <TemporaryEdgesExample />
      </ZoomableStage>
    ),
  },
  {
    id: 'edge-workbench',
    title: 'Link Inspector Workbench',
    category: 'Connections & Routing',
    description:
      'Edit labels, markers, direction, and delete edges by dropping.',
    render: () => (
      <ZoomableStage label="Edge workbench stage">
        <EdgeWorkbenchExample />
      </ZoomableStage>
    ),
  },
  ...(
    [
      ['custom-edges', 'Custom Link Renderers', 'custom'],
      ['delete-edge-drop', 'Detach Link on Drop', 'delete'],
      ['edge-label-renderer', 'Interactive Link Badges', 'labels'],
      ['edge-toolbar', 'Inline Link Actions', 'toolbar'],
      ['edge-markers', 'Arrowheads & Caps', 'markers'],
    ] as const
  ).map(([id, title, mode]) => ({
    id,
    title,
    category: 'Connections & Routing',
    description: `${title} with a dedicated graph and interaction.`,
    render: () => <EdgeFeatureExample mode={mode} />,
  })),
  ...(
    [
      ['floating-edges', 'Perimeter Connectors', 'floating'],
      ['simple-floating-edges', 'Cardinal Connectors', 'simple'],
      ['edge-intersection', 'Drop Node onto Link', 'intersection'],
    ] as const
  ).map(([id, title, mode]) => ({
    id,
    title,
    category: 'Connections & Routing',
    description: `${title} with independently draggable graph elements.`,
    render: () => (
      <ZoomableStage label={`${title} stage`}>
        <FloatingEdgeExample mode={mode} />
      </ZoomableStage>
    ),
  })),
  {
    id: 'drag-handle',
    title: 'Header-Only Dragging',
    category: 'Nodes, Shapes & Containers',
    description: 'Move a rich node only from its dedicated header grip.',
    render: () => (
      <ZoomableStage label="Drag handle stage">
        <DragHandleExample />
      </ZoomableStage>
    ),
  },
  {
    id: 'collisions',
    title: 'Collision Avoidance',
    category: 'Layouts & Simulation',
    description: 'Resolve overlaps while nodes are actively dragged.',
    render: () => (
      <ZoomableStage label="Node collisions stage">
        <CollisionExample />
      </ZoomableStage>
    ),
  },
  {
    id: 'hierarchy-ports',
    title: 'Multi-Port Hierarchy',
    category: 'Layouts & Simulation',
    description: 'Switch hierarchy direction and refine a multi-port layout.',
    render: () => <HierarchyPortsExample />,
  },
  {
    id: 'dagre-tree',
    title: 'Layered Dagre Layout',
    category: 'Layouts & Simulation',
    description: 'Arrange an uneven directed tree using Dagre.',
    render: () => <EngineTreeExample engine="dagre" />,
  },
  {
    id: 'elk-tree',
    title: 'ELK Hierarchical Layout',
    category: 'Layouts & Simulation',
    description: 'Arrange and route a directed tree using ELK layered.',
    render: () => <EngineTreeExample engine="elk" />,
  },
  {
    id: 'elk-multiple-handles',
    title: 'ELK Multi-Port Layout',
    category: 'Layouts & Simulation',
    description: 'Use ELK port constraints and named handles for routing.',
    render: () => <EngineTreeExample engine="elk" multipleHandles />,
  },
  {
    id: 'easy-connect',
    title: 'Full-Card Connecting',
    category: 'Nodes, Shapes & Containers',
    description: 'Connect using the face of a node. Use its header to move it.',
    render: () => <ConnectionPatterns mode="easy" />,
  },
  {
    id: 'connection-line',
    title: 'Styled Drag Preview',
    category: 'Connections & Routing',
    description: 'Drag between handles to preview a curved connection.',
    render: () => <ConnectionPatterns mode="line" />,
  },
  {
    id: 'edge-types',
    title: 'Built-in Link Geometries',
    category: 'Connections & Routing',
    description: 'Move the endpoints to compare the five built-in edge paths.',
    render: () => <ConnectionPatterns mode="types" />,
  },
  {
    id: 'node-intersections',
    title: 'Overlap Detection',
    category: 'Nodes, Shapes & Containers',
    description: 'Move either node to see which bounds intersect.',
    render: () => <ConnectionPatterns mode="overlap" />,
  },
  ...(
    [
      [
        'toolbar',
        'Contextual Card Actions',
        'Nodes, Shapes & Containers',
        'Select a node to open its toolbar.',
      ],
      [
        'update',
        'Live Node State Updates',
        'Nodes, Shapes & Containers',
        'Change the label, appearance, or visibility of the destination.',
      ],
      [
        'events',
        'Lifecycle Event Hooks',
        'Validation & Editing',
        'Draw or reconnect an edge to inspect the event log.',
      ],
      [
        'touch',
        'Touch & Gesture Input',
        'Validation & Editing',
        'Tap a source handle and then a target handle to connect.',
      ],
      [
        'base',
        'Minimal Theme',
        'Canvas Basics & Themes',
        'Edit a graph using minimal component styles.',
      ],
      [
        'dark',
        'Dark Theme',
        'Canvas Basics & Themes',
        'Switch the color mode of the canvas and its controls.',
      ],
      [
        'tailwind',
        'Utility-Class Styling',
        'Canvas Basics & Themes',
        'Nodes styled with utility classes.',
      ],
      [
        'turbo',
        'Neon Accent Theme',
        'Canvas Basics & Themes',
        'Move nodes connected by an animated edge.',
      ],
      [
        'subflow',
        'Nested Subgraphs',
        'Nodes, Shapes & Containers',
        'Move the parent to carry the child. Drag the child within its parent.',
      ],
      [
        'horizontal',
        'Left-to-Right Graph',
        'Layouts & Simulation',
        'Connections leave the right side and enter the left.',
      ],
    ] as const
  ).map(([id, title, category, description]) => ({
    id,
    title,
    category,
    description,
    render: () => <VariantExamples mode={id} />,
  })),
]
