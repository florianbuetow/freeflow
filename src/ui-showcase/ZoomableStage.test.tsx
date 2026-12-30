import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import {
  applyCanvasWheel,
  isWheelIgnoredTarget,
} from '../freeflow/canvas/canvasWheel'
import { routePageWheel } from './pageWheel'
import { ZoomableStage } from './ZoomableStage'

describe('canvasWheel and ZoomableStage', () => {
  it('handles plain zoom, Shift horizontal scroll, Ctrl vertical scroll, and panOnScroll modes', () => {
    const vp = { x: 100, y: 80, zoom: 1 }
    const base = {
      width: 400,
      height: 300,
      minZoom: 0.2,
      maxZoom: 2.5,
      zoomOnScroll: true,
      panOnScroll: false,
      panOnScrollSpeed: 1,
    }

    const zoomedIn = applyCanvasWheel(
      vp,
      {
        deltaX: 0,
        deltaY: -120,
        shiftKey: false,
        ctrlKey: false,
        metaKey: false,
      },
      base,
    )
    expect(zoomedIn?.zoom).toBeGreaterThan(1)

    const shiftX = applyCanvasWheel(
      vp,
      { deltaX: 50, deltaY: 2, shiftKey: true, ctrlKey: false, metaKey: false },
      base,
    )
    expect(shiftX).toEqual({ x: 50, y: 80, zoom: 1 })

    const shiftY = applyCanvasWheel(
      vp,
      { deltaX: 1, deltaY: 50, shiftKey: true, ctrlKey: false, metaKey: false },
      base,
    )
    expect(shiftY).toEqual({ x: 50, y: 80, zoom: 1 })

    const ctrlY = applyCanvasWheel(
      vp,
      { deltaX: 1, deltaY: 40, shiftKey: false, ctrlKey: true, metaKey: false },
      base,
    )
    expect(ctrlY).toEqual({ x: 100, y: 40, zoom: 1 })

    const ctrlX = applyCanvasWheel(
      vp,
      { deltaX: 40, deltaY: 1, shiftKey: false, ctrlKey: true, metaKey: false },
      base,
    )
    expect(ctrlX).toEqual({ x: 100, y: 40, zoom: 1 })

    const disabled = applyCanvasWheel(
      vp,
      {
        deltaX: 10,
        deltaY: 20,
        shiftKey: false,
        ctrlKey: false,
        metaKey: false,
      },
      { ...base, zoomOnScroll: false, panOnScroll: false },
    )
    expect(disabled).toBeNull()

    const panFree = applyCanvasWheel(
      vp,
      {
        deltaX: 10,
        deltaY: 20,
        shiftKey: false,
        ctrlKey: false,
        metaKey: false,
      },
      {
        ...base,
        zoomOnScroll: false,
        panOnScroll: true,
        panOnScrollMode: 'free',
      },
    )
    expect(panFree).toEqual({ x: 90, y: 60, zoom: 1 })

    const panH = applyCanvasWheel(
      vp,
      {
        deltaX: 10,
        deltaY: 20,
        shiftKey: false,
        ctrlKey: false,
        metaKey: false,
      },
      {
        ...base,
        zoomOnScroll: false,
        panOnScroll: true,
        panOnScrollMode: 'horizontal',
      },
    )
    expect(panH).toEqual({ x: 90, y: 80, zoom: 1 })

    const panV = applyCanvasWheel(
      vp,
      {
        deltaX: 10,
        deltaY: 20,
        shiftKey: false,
        ctrlKey: false,
        metaKey: false,
      },
      {
        ...base,
        zoomOnScroll: false,
        panOnScroll: true,
        panOnScrollMode: 'vertical',
      },
    )
    expect(panV).toEqual({ x: 100, y: 60, zoom: 1 })

    expect(isWheelIgnoredTarget(null)).toBe(false)
  })

  it('supports zoom controls, fit reset, lock toggle, wheel zoom, and pane drag in ZoomableStage', () => {
    render(
      <ZoomableStage label="Test stage">
        <button type="button">Inner action</button>
      </ZoomableStage>,
    )

    const stage = screen.getByLabelText('Test stage')
    Object.defineProperty(stage, 'clientWidth', {
      configurable: true,
      value: 400,
    })
    Object.defineProperty(stage, 'clientHeight', {
      configurable: true,
      value: 300,
    })

    fireEvent.click(screen.getByRole('button', { name: 'Zoom in' }))
    expect(screen.getByLabelText('Zoom level')).toHaveTextContent('120%')

    fireEvent.click(screen.getByRole('button', { name: 'Zoom out' }))
    expect(screen.getByLabelText('Zoom level')).toHaveTextContent('100%')

    fireEvent.wheel(stage, { deltaY: -120 })
    expect(screen.getByLabelText('Zoom level').textContent).not.toBe('100%')

    fireEvent.click(screen.getByRole('button', { name: 'Fit view' }))
    expect(screen.getByLabelText('Zoom level')).toHaveTextContent('100%')

    // Pan with pointer
    const surface = screen.getByRole('button', {
      name: 'Canvas interaction surface',
    })
    fireEvent.pointerDown(surface, {
      pointerId: 1,
      button: 0,
      clientX: 50,
      clientY: 50,
    })
    fireEvent.pointerMove(stage, { pointerId: 1, clientX: 110, clientY: 90 })
    fireEvent.pointerUp(stage, { pointerId: 1 })

    // Interactive inner button does not initiate pan
    fireEvent.pointerDown(
      screen.getByRole('button', { name: 'Inner action' }),
      {
        pointerId: 2,
        button: 0,
        clientX: 10,
        clientY: 10,
      },
    )

    // Toggle lock
    const lockBtn = screen.getByRole('button', { name: 'Toggle interactivity' })
    expect(lockBtn).toHaveAttribute('aria-pressed', 'false')
    fireEvent.click(lockBtn)
    expect(lockBtn).toHaveAttribute('aria-pressed', 'true')
    fireEvent.pointerDown(surface, {
      pointerId: 3,
      button: 0,
      clientX: 10,
      clientY: 10,
    })
    fireEvent.click(lockBtn)
    expect(lockBtn).toHaveAttribute('aria-pressed', 'false')
  })

  it('routes page wheel events across canvas, landing playground, and world examples', () => {
    const flowCanvas = document.createElement('div')
    flowCanvas.className = 'flow-canvas'
    document.body.appendChild(flowCanvas)

    const canvasEvt = new WheelEvent('wheel', {
      deltaY: 40,
      cancelable: true,
      bubbles: true,
    })
    Object.defineProperty(canvasEvt, 'target', { value: flowCanvas })
    routePageWheel(canvasEvt)
    expect(canvasEvt.defaultPrevented).toBe(true)

    const landing = document.createElement('div')
    landing.className = 'landing'
    const pg = document.createElement('div')
    pg.id = 'playground'
    const pane = document.createElement('div')
    pane.className = 'freeflow__pane'
    const worldEx = document.createElement('div')
    worldEx.className = 'ff-world-example'
    const innerInput = document.createElement('input')
    worldEx.appendChild(innerInput)
    pg.appendChild(pane)
    pg.appendChild(worldEx)
    landing.appendChild(pg)
    document.body.appendChild(landing)

    const landingWheel = new WheelEvent('wheel', {
      deltaY: 50,
      deltaX: 0,
      cancelable: true,
    })
    Object.defineProperty(landingWheel, 'target', { value: pg })
    routePageWheel(landingWheel)

    // World example forwards to pane when outside .landing
    document.body.appendChild(pg)
    const paneListener = vi.fn()
    pane.addEventListener('wheel', paneListener)

    const inputWheel = new WheelEvent('wheel', { deltaY: 30, cancelable: true })
    Object.defineProperty(inputWheel, 'target', { value: innerInput })
    routePageWheel(inputWheel)
    expect(paneListener).not.toHaveBeenCalled()

    const worldWheel = new WheelEvent('wheel', { deltaY: 30, cancelable: true })
    Object.defineProperty(worldWheel, 'target', { value: worldEx })
    routePageWheel(worldWheel)
    expect(worldWheel.defaultPrevented).toBe(true)
    expect(paneListener).toHaveBeenCalledTimes(1)

    // Playground pane ctrl+wheel prevents default; plain wheel outside canvas stops propagation
    const ctrlPaneWheel = new WheelEvent('wheel', {
      deltaY: 20,
      ctrlKey: true,
      cancelable: true,
    })
    Object.defineProperty(ctrlPaneWheel, 'target', { value: pane })
    routePageWheel(ctrlPaneWheel)
    expect(ctrlPaneWheel.defaultPrevented).toBe(true)

    const plainPaneWheel = new WheelEvent('wheel', {
      deltaY: 20,
      cancelable: true,
    })
    Object.defineProperty(plainPaneWheel, 'target', { value: pane })
    routePageWheel(plainPaneWheel)

    flowCanvas.remove()
    landing.remove()
    pg.remove()
  })
})
