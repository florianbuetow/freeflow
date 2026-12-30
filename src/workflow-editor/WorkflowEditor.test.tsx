import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, it, vi } from 'vitest'
import WorkflowEditor from './WorkflowEditor'

afterEach(() => vi.unstubAllGlobals())
it('executes a branching workflow from the editor, adds a join and toggles the palette', async () => {
  const user = userEvent.setup()
  const { container } = render(<WorkflowEditor mode="workflow" />)
  const sidebar = screen.getByRole('complementary')
  await user.click(within(sidebar).getByRole('button', { name: 'Join' }))
  expect(screen.getAllByText('Join')).toHaveLength(2)
  await user.click(screen.getByRole('button', { name: 'Run workflow' }))
  expect(await screen.findByText('Workflow completed')).toBeInTheDocument()
  expect(
    container.querySelectorAll('[data-run-status="completed"]'),
  ).toHaveLength(5)
  expect(screen.getAllByText('PRODUCT RELEASE', { exact: true })).toHaveLength(
    2,
  )
  await user.click(screen.getByRole('button', { name: 'Toggle sidebar' }))
  expect(sidebar).not.toBeInTheDocument()
})
it('configures model endpoints and edits AI node prompts', async () => {
  const user = userEvent.setup()
  render(<WorkflowEditor mode="ai" />)
  const settings = screen.getByRole('button', { name: 'Open Settings' })
  await user.click(settings)
  await user.clear(screen.getByLabelText('Chat completions endpoint'))
  await user.paste('http://localhost:9000/chat')
  expect(screen.getByLabelText('Chat completions endpoint')).toHaveValue(
    'http://localhost:9000/chat',
  )
  expect(screen.getByLabelText('API key')).toHaveAttribute('type', 'password')
  await user.clear(screen.getByLabelText('Default text model'))
  await user.click(screen.getByRole('button', { name: 'Close settings' }))
  const prompt = screen.getAllByRole('textbox', {
    name: 'Text',
  })[0]
  await user.clear(prompt)
  await user.type(prompt, 'New prompt')
  expect(prompt).toHaveValue('New prompt')
  await user.click(screen.getByRole('button', { name: 'Run workflow' }))
  expect(
    screen.getAllByText(/Configure the text endpoint/).length,
  ).toBeGreaterThan(0)
  expect(screen.getByRole('alert')).toHaveClass('wf-node-result--failed')
})

it('offers only image sizes supported by the selected image model', async () => {
  const user = userEvent.setup()
  render(<WorkflowEditor mode="ai" />)
  await user.click(screen.getByRole('button', { name: 'Close' }))
  const model = screen.getByLabelText('Image model')
  const size = screen.getByLabelText('Image size')
  expect(size).toHaveValue('256x256')
  await user.selectOptions(model, 'dall-e-3')
  expect(size).toHaveValue('1024x1024')
  expect(
    within(size)
      .getAllByRole('option')
      .map((option) => option.textContent),
  ).toEqual(['1024x1024', '1024x1792', '1792x1024'])
  await user.selectOptions(model, 'dall-e-2')
  expect(size).toHaveValue('256x256')
  expect(
    within(size)
      .getAllByRole('option')
      .map((option) => option.textContent),
  ).toEqual(['256x256', '512x512', '1024x1024'])
  await user.selectOptions(model, '')
  await user.click(screen.getByRole('button', { name: 'Settings' }))
  fireEvent.change(screen.getByLabelText('Default image model'), {
    target: { value: 'gpt-image-1' },
  })
  expect(size).toHaveValue('1024x1024')
})

it('adds an AI trigger with a run action and a single outgoing trigger port', async () => {
  const user = userEvent.setup()
  render(<WorkflowEditor mode="ai" />)
  await user.click(screen.getByRole('button', { name: 'Close' }))
  await user.click(screen.getByRole('button', { name: 'Workflow Trigger' }))
  const trigger = screen
    .getByRole('heading', { name: 'Workflow Trigger' })
    .closest('.wf-block')
  if (!(trigger instanceof HTMLElement))
    throw new Error('Missing workflow trigger')
  expect(
    within(trigger).getByRole('button', { name: 'Trigger output' }),
  ).toBeVisible()
  expect(
    within(trigger).queryByRole('button', { name: 'Trigger input' }),
  ).toBeNull()
  await user.click(
    within(trigger).getByRole('button', { name: 'Run Workflow Trigger' }),
  )
  expect(await within(trigger).findByText('Triggered')).toBeInTheDocument()
})

it('locks one AI text input without changing its prompt or the other input', async () => {
  const user = userEvent.setup()
  render(<WorkflowEditor mode="ai" />)
  await user.click(screen.getByRole('button', { name: 'Close' }))
  const [first, second] = screen.getAllByRole('textbox', { name: 'Text' })
  const [lock] = screen.getAllByRole('button', { name: 'Lock text' })
  const value = (first as HTMLTextAreaElement).value
  await user.click(lock)
  expect(lock).toHaveAttribute('aria-pressed', 'true')
  expect(first).toBeDisabled()
  expect(first).toHaveValue(value)
  expect(second).toBeEnabled()
  await user.click(lock)
  await user.clear(first)
  await user.paste('Updated input')
  expect(first).toHaveValue('Updated input')
})

it('inserts a node on a workflow connection and removes its connections when deleted', async () => {
  const user = userEvent.setup()
  const { container } = render(<WorkflowEditor mode="workflow" />)
  const insertionButtons = screen.getAllByRole('button', {
    name: 'Insert a node on this connection',
  })
  expect(insertionButtons).toHaveLength(4)
  await user.click(insertionButtons[0])
  const menu = screen.getByRole('group', { name: 'Insert node' })
  expect(
    within(menu)
      .getAllByRole('button')
      .map((button) => button.textContent),
  ).toEqual(['Transform', 'Join', 'Branch'])
  await user.click(within(menu).getByRole('button', { name: 'Join' }))
  expect(screen.queryByRole('group', { name: 'Insert node' })).toBeNull()
  expect(container.querySelectorAll('.freeflow__edge-path')).toHaveLength(5)
  await user.click(screen.getByRole('button', { name: 'Run workflow' }))
  expect(await screen.findByText('Workflow completed')).toBeInTheDocument()
  expect(screen.getAllByText('PRODUCT RELEASE', { exact: true })).toHaveLength(
    2,
  )
  await user.click(screen.getByRole('button', { name: 'Delete Join' }))
  expect(screen.queryByRole('heading', { name: 'Join' })).toBeNull()
  expect(container.querySelectorAll('.freeflow__edge-path')).toHaveLength(3)
})

it(
  'accepts a known sidebar drop, ignores unrelated data, and lays out the new node',
  { timeout: 15_000 },
  async () => {
    const { container } = render(<WorkflowEditor mode="workflow" standalone />)
    const user = userEvent.setup()
    const stage = container.querySelector('.wf-stage')
    if (!stage) throw new Error('Missing workflow drop surface')
    for (const type of ['unknown', 'join']) {
      fireEvent.drop(stage, {
        dataTransfer: { getData: () => type },
        clientX: 120,
        clientY: 200,
      })
    }
    const nodes = container.querySelectorAll('.freeflow__node')
    expect(nodes).toHaveLength(6)
    const added = screen
      .getByRole('heading', { name: 'Join' })
      .closest('.freeflow__node')
    if (!added) throw new Error('Missing the dropped node')
    const before = added.getAttribute('style')
    await user.click(screen.getByRole('button', { name: 'Settings' }))
    await user.click(screen.getByRole('button', { name: 'Auto layout' }))
    await waitFor(() => expect(added.getAttribute('style')).not.toBe(before), {
      timeout: 10_000,
    })
    expect(screen.queryByRole('link', { name: 'Download project' })).toBeNull()
  },
)

it('lets the user cancel an AI run while the model request is pending', async () => {
  const request = vi.fn(
    (_url, options: RequestInit) =>
      new Promise((_resolve, reject) => {
        options.signal?.addEventListener(
          'abort',
          () => reject(new DOMException('Aborted', 'AbortError')),
          { once: true },
        )
      }),
  )
  vi.stubGlobal('fetch', request)
  const user = userEvent.setup()
  render(<WorkflowEditor mode="ai" />)
  await user.click(screen.getByRole('button', { name: 'Open Settings' }))
  await user.click(screen.getByLabelText('API key'))
  await user.paste('local-fixture-key')
  await user.click(screen.getByRole('button', { name: 'Close settings' }))
  await user.click(screen.getByRole('button', { name: 'Run workflow' }))
  await waitFor(() => expect(request).toHaveBeenCalledOnce())
  await user.click(screen.getByRole('button', { name: 'Cancel run' }))
  expect(await screen.findByText('Run cancelled')).toBeInTheDocument()
})

it('runs image generation with the chosen dimensions and shows its output on the image node', async () => {
  const image = 'R0lGODlhBAADAPAAABcgM9f2lCH5BAAAAAAALAAAAAAEAAMAAAIEhB1xVgA7'
  const request = vi
    .fn()
    .mockResolvedValueOnce(
      Response.json({ choices: [{ message: { content: 'A green aurora' } }] }),
    )
    .mockResolvedValueOnce(Response.json({ data: [{ b64_json: image }] }))
  vi.stubGlobal('fetch', request)
  const user = userEvent.setup()
  render(<WorkflowEditor mode="ai" />)
  await user.click(screen.getByRole('button', { name: 'Open Settings' }))
  await user.click(screen.getByLabelText('API key'))
  await user.paste('local-fixture-key')
  await user.click(screen.getByRole('button', { name: 'Close settings' }))
  await user.selectOptions(screen.getByLabelText('Image model'), 'dall-e-2')
  await user.selectOptions(screen.getByLabelText('Image size'), '512x512')
  await user.click(screen.getByRole('button', { name: 'Run Generate Image' }))
  expect(
    await screen.findByAltText('Generated workflow result'),
  ).toHaveAttribute('src', 'data:image/gif;base64,' + image)
  expect(JSON.parse(request.mock.calls[1][1].body)).toMatchObject({
    model: 'dall-e-2',
    prompt: 'A green aurora',
    size: '512x512',
  })
})
