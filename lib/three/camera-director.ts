// Adapted from Witness (Evidence Time Machine), MIT License, Copyright (c) 2026 Evidence Time Machine contributors.
import { gsap } from 'gsap'

// Possession: keep camera moves on the wall clock. With lag smoothing, a slow GPU makes gsap stretch
// time, so an 8 second walk could take a minute. Better to drop frames and arrive on time.
gsap.ticker.lagSmoothing(0)
export type Vec3 = readonly [number, number, number]
export interface Pose { position: Vec3; target: Vec3 }
export interface Keyframe { pose: Pose; duration: number }

/** The camera surface the director needs. A three.js PerspectiveCamera satisfies it. */
export interface CameraLike {
  position: { set(x: number, y: number, z: number): unknown; x: number; y: number; z: number }
  lookAt(x: number, y: number, z: number): void
}
/** The controls surface the director needs. drei/three-stdlib OrbitControls satisfies it. */
export interface ControlsLike {
  enabled: boolean
  target: { set(x: number, y: number, z: number): unknown; x: number; y: number; z: number }
}

interface Proxy {
  px: number
  py: number
  pz: number
  tx: number
  ty: number
  tz: number
}

/**
 * The only code that moves the camera. One timeline at a time: starting a new move kills the old one,
 * so two animations can never fight over the camera. With reduced motion every move is instant.
 */
export class CameraDirector {
  private proxy: Proxy
  private tl: gsap.core.Timeline | null = null
  private onDone: (() => void) | null = null

  constructor(
    private camera: CameraLike,
    private controls: ControlsLike | null,
    private opts: { reducedMotion: boolean; onChange?: () => void },
  ) {
    const t = controls?.target ?? { x: 0, y: 0, z: 0 }
    this.proxy = { px: camera.position.x, py: camera.position.y, pz: camera.position.z, tx: t.x, ty: t.y, tz: t.z }
  }

  get isAnimating(): boolean {
    return this.tl !== null
  }

  get pose(): Pose {
    const p = this.proxy
    return { position: [p.px, p.py, p.pz], target: [p.tx, p.ty, p.tz] }
  }

  setReducedMotion(reduced: boolean) {
    this.opts.reducedMotion = reduced
  }

  /** Lets the user drive the camera (orbit) again, or freezes it while the director is in charge. */
  setUserControl(enabled: boolean) {
    if (this.controls) this.controls.enabled = enabled
  }

  /** Read the camera's current place, e.g. after the user orbited. */
  syncFromCamera() {
    if (this.tl) return
    const t = this.controls?.target ?? { x: this.proxy.tx, y: this.proxy.ty, z: this.proxy.tz }
    this.proxy = { px: this.camera.position.x, py: this.camera.position.y, pz: this.camera.position.z, tx: t.x, ty: t.y, tz: t.z }
  }

  goTo(pose: Pose, duration: number, onComplete?: () => void) {
    this.play([{ pose, duration }], onComplete)
  }

  /** Plays keyframes in order. onComplete runs only if the move finishes or is skipped, never if cancelled. */
  play(keyframes: readonly Keyframe[], onComplete?: () => void) {
    this.kill()
    this.setUserControl(false)
    if (this.opts.reducedMotion || keyframes.every((k) => k.duration <= 0)) {
      const last = keyframes[keyframes.length - 1]
      if (last) this.apply(last.pose)
      onComplete?.()
      return
    }
    this.onDone = onComplete ?? null
    const tl = gsap.timeline({
      onUpdate: () => this.render(),
      onComplete: () => {
        this.tl = null
        const done = this.onDone
        this.onDone = null
        done?.()
      },
    })
    for (const k of keyframes) {
      tl.to(this.proxy, { ...toProxy(k.pose), duration: k.duration, ease: 'power2.inOut' })
    }
    this.tl = tl
  }

  /** Jump to the end of the current move and run its completion. */
  skip() {
    this.tl?.progress(1)
  }

  /** Stop where we are. The completion does not run. */
  cancel() {
    this.kill()
  }

  dispose() {
    this.kill()
  }

  private kill() {
    if (this.tl) {
      this.onDone = null
      this.tl.kill()
      this.tl = null
    }
  }

  private apply(pose: Pose) {
    Object.assign(this.proxy, toProxy(pose))
    this.render()
  }

  private render() {
    const p = this.proxy
    this.camera.position.set(p.px, p.py, p.pz)
    this.controls?.target.set(p.tx, p.ty, p.tz)
    this.camera.lookAt(p.tx, p.ty, p.tz)
    this.opts.onChange?.()
  }
}

function toProxy({ position, target }: Pose): Proxy {
  const [px, py, pz] = position as Vec3
  const [tx, ty, tz] = target as Vec3
  return { px, py, pz, tx, ty, tz }
}
