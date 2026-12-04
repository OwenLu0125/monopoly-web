import { useEffect, useState } from 'react'

const MUTE_KEY = 'monopoly-ui-muted'
let context: AudioContext | undefined
let bus: GainNode | undefined
let noise: AudioBuffer | undefined
let muted = false
const masterVolume = 0.32
// This stream belongs to synthesis. Engine dice and decks use their own randomness.
let noiseSeed = 0x19492a83
function variation() {
  noiseSeed = (Math.imul(noiseSeed, 1664525) + 1013904223) >>> 0
  return noiseSeed / 4294967296
}

export function useSound() {
  const [isMuted, setMuted] = useState(() => {
    try { return localStorage.getItem(MUTE_KEY) === '1' } catch { return false }
  })

  useEffect(() => {
    muted = isMuted
    if (context && bus) bus.gain.value = muted ? 0 : masterVolume
    const unlock = (event: Event) => {
      if (!event.isTrusted || muted || !window.AudioContext) return
      try {
        if (!context) {
          context = new AudioContext()
          bus = context.createGain()
          bus.gain.value = masterVolume
          bus.connect(context.destination)
          noise = context.createBuffer(1, context.sampleRate * .25, context.sampleRate)
          const samples = noise.getChannelData(0)
          for (let i = 0; i < samples.length; i++) samples[i] = variation() * 2 - 1
        }
        if (context.state === 'suspended') void context.resume().catch(() => {})
      } catch { /* Audio is optional on browsers without a usable output. */ }
    }
    window.addEventListener('click', unlock, true)
    window.addEventListener('keydown', unlock, true)
    return () => {
      window.removeEventListener('click', unlock, true)
      window.removeEventListener('keydown', unlock, true)
    }
  }, [isMuted])

  return { isMuted, toggleSound: () => {
    const next = !isMuted
    try { localStorage.setItem(MUTE_KEY, next ? '1' : '0') } catch { /* Use the session preference. */ }
    setMuted(next)
  } }
}

type Cue = 'roll' | 'step' | 'buy' | 'cash' | 'rent' | 'card' | 'jail' | 'win'
const melodies: Record<Exclude<Cue, 'roll' | 'card'>, number[]> = {
  step: [180], buy: [523, 659, 784], cash: [659, 988], rent: [392, 277], jail: [190, 110], win: [392, 523, 659, 784, 1047],
}

export function playSound(cue: Cue) {
  if (!context || !bus || muted || context.state !== 'running') return
  const audio = context
  const output = bus
  const start = audio.currentTime
  function play(source: AudioScheduledSourceNode, at: number, length: number, volume: number, input: AudioNode = source) {
    const envelope = audio.createGain()
    input.connect(envelope).connect(output)
    envelope.gain.setValueAtTime(.001, at)
    envelope.gain.exponentialRampToValueAtTime(volume, at + .008)
    envelope.gain.exponentialRampToValueAtTime(.001, at + length)
    source.start(at)
    source.stop(at + length)
    source.onended = () => { source.disconnect(); input.disconnect(); envelope.disconnect() }
  }
  if (cue === 'roll' || cue === 'card') {
    for (let i = 0; i < (cue === 'roll' ? 6 : 1); i++) {
      const source = audio.createBufferSource()
      source.buffer = noise ?? null
      const filter = audio.createBiquadFilter()
      filter.type = 'bandpass'
      filter.frequency.value = cue === 'card' ? 1900 : 740 + variation() * 620
      source.connect(filter)
      play(source, start + i * .065, cue === 'card' ? .14 : .055, .3, filter)
    }
    return
  }
  melodies[cue].forEach((frequency, index) => {
    const oscillator = audio.createOscillator()
    const at = start + index * .086
    oscillator.type = cue === 'jail' || cue === 'rent' ? 'triangle' : 'sine'
    oscillator.frequency.setValueAtTime(frequency * (cue === 'step' ? .9 + variation() * .2 : 1), at)
    if (cue === 'step') oscillator.frequency.exponentialRampToValueAtTime(80, at + .052)
    play(oscillator, at, cue === 'step' ? .056 : .21, cue === 'step' ? .14 : .25)
  })
}
