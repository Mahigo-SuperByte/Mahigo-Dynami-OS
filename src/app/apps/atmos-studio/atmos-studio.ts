import {ChangeDetectionStrategy, Component, inject} from '@angular/core';
import {MatIconModule} from '@angular/material/icon';
import {AtmosAudio} from '../../core/services/atmos-audio';
import {AtmosPresetId, SurroundFormatId} from '../../core/models/os-types';

const PRESETS: {id: AtmosPresetId; label: string; detail: string}[] = [
  {id: 'cinema', label: 'Cinema', detail: 'Wide 7.1.4 spatial field with deep LFE warmth'},
  {id: 'music', label: 'Music', detail: 'Balanced stereo-to-height harmonic clarity'},
  {id: 'gaming', label: 'Gaming', detail: 'Pinpoint 360° directional cues for FRVR & Mana GS'},
  {id: 'voice', label: 'Voice', detail: 'Focused center channel for ElevenLabs & TurboScribe'},
  {id: 'studio', label: 'Studio', detail: 'Flat reference response'},
  {id: 'bypass', label: 'Bypass', detail: 'Mute spatial processing'},
];

const SURROUND_FORMATS: {id: SurroundFormatId; label: string; detail: string}[] = [
  {id: 'dolby-atmos-7.1.4', label: 'Dolby Atmos 7.1.4', detail: 'OpenAL HRTF + 4 Overhead Height Channels + LFE'},
  {id: 'openal-hrtf-3d', label: 'OpenAL HRTF 3D', detail: 'Full binaural 360° object azimuth & elevation'},
  {id: 'cinema-5.1', label: 'Cinema 5.1 Surround', detail: 'Front + Surround bed without overhead height'},
  {id: 'binaural-stereo', label: 'Binaural Stereo', detail: 'Clean direct front stereo reference'},
];

@Component({
  selector: 'app-atmos-studio',
  imports: [MatIconModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="h-full overflow-y-auto p-5 space-y-5" style="background: var(--os-bg); color: var(--os-text);">
      <div class="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 class="text-lg font-bold">OpenAL · Dolby Atmos 7.1.4 Spatial Engine</h2>
          <p class="text-xs" style="color: var(--os-muted);">
            Real-time Web Audio HRTF 3D positioning across Playwright Chromium Browser &amp; all system windows
          </p>
        </div>
        <div class="flex items-center gap-2">
          <button
            type="button"
            (click)="atmos.playSpatialSweepTest()"
            class="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold"
            style="background: var(--os-accent); color: var(--os-accent-contrast);"
          >
            <mat-icon class="!text-[16px] !w-4 !h-4">graphic_eq</mat-icon>
            <span>Test 7.1.4 Sweep</span>
          </button>

          <button
            type="button"
            (click)="atmos.toggleAmbientSoundscape()"
            class="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border text-xs font-medium"
            [style.border-color]="atmos.ambientActive() ? 'var(--os-accent)' : 'var(--os-border)'"
            [style.background]="atmos.ambientActive() ? 'var(--os-accent-soft)' : 'var(--os-surface)'"
          >
            <mat-icon class="!text-[16px] !w-4 !h-4">{{ atmos.ambientActive() ? 'stop' : 'music_note' }}</mat-icon>
            <span>{{ atmos.ambientActive() ? 'Stop Ambient' : 'Ambient Chord' }}</span>
          </button>
        </div>
      </div>

      <!-- Playwright Browser OpenAL Surround Bridge -->
      <div
        class="p-4 rounded-xl border flex flex-wrap items-center justify-between gap-3"
        style="background: var(--os-surface); border-color: var(--os-border);"
      >
        <div class="flex items-center gap-3">
          <div class="w-9 h-9 rounded-xl flex items-center justify-center" style="background: var(--os-accent-soft);">
            <mat-icon style="color: var(--os-accent);">surround_sound</mat-icon>
          </div>
          <div>
            <div class="text-xs font-semibold">Playwright Chromium OpenAL Audio Bridge</div>
            <div class="text-[11px]" style="color: var(--os-muted);">
              {{
                atmos.browserAudioConnected()
                  ? (atmos.browserStreamActive() ? 'Streaming live PCM into 7.1.4 matrix' : 'Connected — listening for browser audio')
                  : 'Open any Playwright Browser window to stream web & game audio'
              }}
            </div>
          </div>
        </div>
        <button
          type="button"
          (click)="atmos.setBrowserMuted(!atmos.browserAudioMuted())"
          class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium"
          [style.border-color]="!atmos.browserAudioMuted() ? 'var(--os-accent)' : 'var(--os-border)'"
          style="background: var(--os-bg);"
        >
          <mat-icon class="!text-[15px] !w-4 !h-4">{{ atmos.browserAudioMuted() ? 'volume_off' : 'volume_up' }}</mat-icon>
          <span>{{ atmos.browserAudioMuted() ? 'Unmute Browser' : 'Browser Audio Active' }}</span>
        </button>
      </div>

      <!-- 12-Channel Speaker Array -->
      <div class="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-2.5">
        @for (sp of atmos.speakers(); track sp.id) {
          <div
            class="p-3 rounded-xl border transition-all"
            style="background: var(--os-surface); border-color: var(--os-border);"
          >
            <div class="flex items-center justify-between text-xs font-semibold mb-1.5">
              <span>{{ sp.id }}</span>
              <span class="tabular-nums text-[11px]" style="color: var(--os-muted);">
                {{ (sp.level * 100).toFixed(0) }}%
              </span>
            </div>
            <div class="text-[11px] mb-2" style="color: var(--os-muted);">{{ sp.label }} · {{ sp.group }}</div>
            <div class="h-1.5 w-full rounded-full overflow-hidden" style="background: var(--os-bg);">
              <div
                class="h-full rounded-full transition-all duration-75"
                [style.width.%]="sp.level * 100"
                style="background: var(--os-accent);"
              ></div>
            </div>
          </div>
        }
      </div>

      <!-- OpenAL / Dolby Atmos Surround Formats -->
      <div>
        <h3 class="text-xs font-semibold mb-2.5" style="color: var(--os-muted);">Surround Output Format</h3>
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          @for (f of formats; track f.id) {
            <button
              type="button"
              (click)="atmos.setSurroundFormat(f.id)"
              class="p-3 rounded-xl border text-left transition-colors"
              [style.background]="atmos.surroundFormat() === f.id ? 'var(--os-accent-soft)' : 'var(--os-surface)'"
              [style.border-color]="atmos.surroundFormat() === f.id ? 'var(--os-accent)' : 'var(--os-border)'"
            >
              <div class="text-xs font-semibold">{{ f.label }}</div>
              <div class="text-[11px] mt-0.5" style="color: var(--os-muted);">{{ f.detail }}</div>
            </button>
          }
        </div>
      </div>

      <!-- Presets -->
      <div>
        <h3 class="text-xs font-semibold mb-2.5" style="color: var(--os-muted);">Atmos Acoustic Profiles</h3>
        <div class="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
          @for (p of presets; track p.id) {
            <button
              type="button"
              (click)="atmos.setPreset(p.id)"
              class="p-3 rounded-xl border text-left transition-colors"
              [style.background]="atmos.preset() === p.id ? 'var(--os-accent-soft)' : 'var(--os-surface)'"
              [style.border-color]="atmos.preset() === p.id ? 'var(--os-accent)' : 'var(--os-border)'"
            >
              <div class="text-xs font-semibold">{{ p.label }}</div>
              <div class="text-[11px] mt-0.5" style="color: var(--os-muted);">{{ p.detail }}</div>
            </button>
          }
        </div>
      </div>

      <!-- Parametric Spatial Controls -->
      <div
        class="p-4 rounded-xl border grid grid-cols-1 sm:grid-cols-2 gap-4"
        style="background: var(--os-surface); border-color: var(--os-border);"
      >
        <div>
          <div class="flex justify-between text-xs mb-1.5">
            <span>Master Gain</span>
            <span class="tabular-nums">{{ (atmos.masterVolume() * 100).toFixed(0) }}%</span>
          </div>
          <input
            type="range"
            min="0"
            max="1"
            step="0.05"
            [value]="atmos.masterVolume()"
            (input)="atmos.setVolume(+$any($event.target).value)"
            aria-label="Master Volume"
            class="w-full accent-blue-500"
          />
        </div>

        <div>
          <div class="flex justify-between text-xs mb-1.5">
            <span>3D Spatial Width</span>
            <span class="tabular-nums">{{ (atmos.spatialWidth() * 100).toFixed(0) }}%</span>
          </div>
          <input
            type="range"
            min="0"
            max="1.2"
            step="0.05"
            [value]="atmos.spatialWidth()"
            (input)="atmos.setEq(atmos.subGain(), atmos.airGain(), +$any($event.target).value)"
            aria-label="Spatial Width"
            class="w-full accent-blue-500"
          />
        </div>

        <div>
          <div class="flex justify-between text-xs mb-1.5">
            <span>LFE Sub Bass (95Hz)</span>
            <span class="tabular-nums">{{ atmos.subGain() }} dB</span>
          </div>
          <input
            type="range"
            min="-6"
            max="10"
            step="0.5"
            [value]="atmos.subGain()"
            (input)="atmos.setEq(+$any($event.target).value, atmos.airGain(), atmos.spatialWidth())"
            aria-label="LFE Sub Bass"
            class="w-full accent-blue-500"
          />
        </div>

        <div>
          <div class="flex justify-between text-xs mb-1.5">
            <span>Height Air (6.5kHz)</span>
            <span class="tabular-nums">{{ atmos.airGain() }} dB</span>
          </div>
          <input
            type="range"
            min="-6"
            max="10"
            step="0.5"
            [value]="atmos.airGain()"
            (input)="atmos.setEq(atmos.subGain(), +$any($event.target).value, atmos.spatialWidth())"
            aria-label="Height Air"
            class="w-full accent-blue-500"
          />
        </div>
      </div>
    </div>
  `,
})
export class AtmosStudio {
  readonly atmos = inject(AtmosAudio);
  readonly presets = PRESETS;
  readonly formats = SURROUND_FORMATS;
}
