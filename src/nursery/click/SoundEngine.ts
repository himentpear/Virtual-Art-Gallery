export type SoundEffectName =
  | 'click'
  | 'move'
  | 'turn'
  | 'push'
  | 'blocked'
  | 'spring'
  | 'switch'
  | 'gate'
  | 'exit'
  | 'clear'
  | 'unlock'
  | 'trap'
  | 'crush'
  | 'conveyor'
  | 'crumble'
  | 'break'
  | 'mirror_draw'
  | 'mirror_erase'
  | 'slash'
  | 'laser_lock'
  | 'prism';

class SoundEngineImpl {
  private ctx: AudioContext | null = null;
  private muted: boolean = false;
  private volume: number = 0.65;

  setMuted(muted: boolean) {
    this.muted = muted;
  }

  isMuted(): boolean {
    return this.muted;
  }

  setVolume(vol: number) {
    this.volume = Math.max(0, Math.min(1, vol));
  }

  getVolume(): number {
    return this.volume;
  }

  private ensureContext(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return null;
    if (!this.ctx) {
      try {
        this.ctx = new AudioCtx();
      } catch {
        return null;
      }
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private playTone(
    freq: number,
    durationMs: number,
    type: OscillatorType = 'square',
    delayMs = 0,
    freqEnd?: number
  ) {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime + delayMs / 1000;
    const dur = durationMs / 1000;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (freqEnd !== undefined) {
      osc.frequency.linearRampToValueAtTime(freqEnd, now + dur);
    }

    const peak = 0.12 * this.volume;
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(peak, now + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + dur);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + dur + 0.01);
  }

  play(effect: SoundEffectName) {
    if (this.muted) return;
    switch (effect) {
      case 'click':
        this.playTone(680, 28, 'square', 0, 420);
        break;
      case 'move':
        this.playTone(320, 42, 'triangle', 0, 390);
        break;
      case 'turn':
        this.playTone(460, 35, 'square', 0, 520);
        break;
      case 'push':
        this.playTone(190, 65, 'sawtooth', 0, 150);
        break;
      case 'blocked':
        this.playTone(125, 55, 'square', 0, 95);
        break;
      case 'spring':
        this.playTone(260, 110, 'triangle', 0, 680);
        break;
      case 'switch':
        this.playTone(780, 35, 'square', 0, 920);
        break;
      case 'gate':
        this.playTone(340, 50, 'square', 0, 480);
        this.playTone(510, 55, 'square', 45, 620);
        break;
      case 'exit':
        this.playTone(587.33, 70, 'square', 0);
        this.playTone(880, 110, 'square', 65);
        break;
      case 'clear':
        this.playTone(523.25, 80, 'square', 0);
        this.playTone(659.25, 80, 'square', 85);
        this.playTone(783.99, 80, 'square', 170);
        this.playTone(1046.5, 190, 'square', 255);
        break;
      case 'unlock':
        this.playTone(440, 60, 'triangle', 0);
        this.playTone(660, 90, 'triangle', 60);
        break;
      case 'trap':
        this.playTone(390, 70, 'sawtooth', 0);
        this.playTone(250, 90, 'sawtooth', 55);
        this.playTone(130, 140, 'square', 120);
        break;
      case 'crush':
        this.playTone(135, 85, 'square', 0);
        this.playTone(95, 95, 'sawtooth', 45);
        this.playTone(540, 80, 'triangle', 100);
        break;
      case 'conveyor':
        this.playTone(310, 40, 'triangle', 0);
        this.playTone(405, 45, 'triangle', 40);
        break;
      case 'crumble':
        this.playTone(230, 50, 'square', 0);
        this.playTone(165, 55, 'triangle', 45);
        this.playTone(115, 70, 'square', 90);
        break;
      case 'break':
        this.playTone(260, 40, 'sawtooth', 0, 140);
        this.playTone(170, 60, 'square', 30, 90);
        this.playTone(320, 45, 'triangle', 70, 210);
        break;
      case 'mirror_draw':
        this.playTone(520, 45, 'square', 0, 780);
        this.playTone(1040, 60, 'triangle', 32, 1180);
        break;
      case 'mirror_erase':
        this.playTone(620, 55, 'triangle', 0, 260);
        this.playTone(340, 40, 'square', 25, 180);
        break;
      case 'slash':
        this.playTone(980, 95, 'sawtooth', 0, 180);
        this.playTone(1320, 75, 'square', 22, 760);
        break;
      case 'laser_lock':
        this.playTone(880, 42, 'square', 0);
        this.playTone(1174.66, 75, 'square', 42);
        break;
      case 'prism':
        this.playTone(659.25, 45, 'triangle', 0);
        this.playTone(987.77, 50, 'triangle', 30);
        this.playTone(1318.51, 70, 'triangle', 65);
        break;
    }
  }
}

export const soundEngine = new SoundEngineImpl();
