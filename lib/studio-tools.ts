import { catalog } from './plans.mjs'

export const tools = {
  soundboard: {
    heading: 'Custom Soundboard',
    title: 'Free Online Soundboard · Upload Your Own Sounds',
    label: 'Soundboard',
    answer:
      'Play six sound effects from your keyboard or touchscreen. Import short clips, loop a pad or stop all sounds. Your files stay in this browser.',
    steps: [
      'Open Load & loop, then choose Load under a pad. Pick a WAV or MP3 clip you own or have permission to use.',
      'Press a pad or its number key to trigger it. Turn on Loop before playing a repeating cue. Press that pad again to stop it.',
      'Use Stop all to silence the pads. Add hits in the grid to arrange a loop, then export WAV to keep the custom sounds.',
    ],
    example:
      'For a podcast intro, load a short intro sting on 1 and a chime on 2. Loop the sting, trigger the chime once and stop both before you speak.',
    faq: [
      [
        'Which clips can I load?',
        'Each slot accepts up to 8 MB and 10 seconds of browser-decodable audio. Try WAV or MP3. Clips are mixed to mono and peak-normalized.',
      ],
      [
        'Will my files be uploaded or shared?',
        'No. Only decoded audio is stored in this browser. Links and QR cards play the rhythm with built-in sounds. An exported WAV or stem contains the sounds you used.',
      ],
      [
        'Can I reuse these sounds on the drum pad?',
        'Yes. Open Drum pad from this project. Each sound stays assigned to the same track. Choose Save beat to keep a separate copy in My beats.',
      ],
      [
        'Does the board record my live performance?',
        'The pad loops are for live playback. Use Drum pad to capture hits in the grid. WAV and stem exports follow the grid, with a new hit cutting off the previous sample on that track.',
      ],
    ],
  },
  'drum-pad': {
    heading: 'Online Drum Pad',
    title: 'Online Drum Pad · Play and Record Drum Hits Free',
    label: 'Drum pad',
    answer:
      'Play drums with keys 1–6, a mouse or touch. Record hits into a 16-step loop, edit the timing on the grid and export your beat.',
    steps: [
      'Press a pad to play a sound. Keys 1 through 6 run from kick to percussion. Hold Shift while playing for softer hits.',
      'Set the tempo and press Record hits. Play over the loop. Each hit snaps to the nearest step, including the swing offset.',
      'Press Finish or stop the loop. Edit individual steps, save the beat or export a WAV, six stems or a MIDI drum pattern.',
    ],
    example:
      'Try 90 BPM. Tap 1 on beats one and three, 2 on beats two and four, then add steady taps on 3 for the hi-hat.',
    faq: [
      [
        'Can I start with empty pads?',
        'Use Clear to empty the current grid while keeping your sounds. Record hits starts the clock even with an empty grid.',
      ],
      [
        'Can I play my own samples?',
        'Yes. Load clips on the Soundboard, then return to Drum pad. Your six tracks use the same sounds across both tools.',
      ],
      [
        'What does recording capture?',
        'Recording places hits on the active pattern. It does not record your microphone or other apps. A second hit on the same step replaces the previous velocity.',
      ],
      [
        'How can I reduce monitoring delay?',
        'Try wired headphones or the built-in speaker. Bluetooth can add delay. The editor does not compensate for hardware latency.',
      ],
    ],
  },
  'beat-sequencer': {
    heading: 'Beat Sequencer',
    title: 'Online Beat Sequencer · Arrange Drum Patterns and Export MIDI',
    label: 'Sequencer',
    answer:
      'Write up to four drum patterns and arrange up to ' +
      catalog.freeBars +
      ' bars for free. Edit the order, audition each part and export the whole sequence.',
    steps: [
      'Edit pattern A on the grid. Open Arrange to duplicate it as B or start an empty pattern. Each pattern contains six tracks and 16 steps.',
      'Choose a pattern and use Add bar to append it. Select a bar to move or remove it. Repeated bars follow edits to their source pattern.',
      'Choose Song and press Play. Save beat keeps all patterns and the order. Export follows the selected Pattern or Song mode.',
    ],
    example:
      'Build A · A · B · A. Duplicate A, change the last two snare hits in B, then return to A for the final bar. At 120 BPM the four bars last eight seconds.',
    faq: [
      [
        'How do I make a 32-step or 64-step beat?',
        'Arrange two or four bars in Song mode. Each bar has 16 steps in 4/4. All bars share tempo, swing, kit and mixer settings.',
      ],
      [
        'How do I change only one repeated bar?',
        'Duplicate its pattern, edit the copy and select the bar in the order. Use Replace to assign the new pattern to that bar.',
      ],
      [
        'What will my friend receive?',
        'A link carries all patterns, their order and the selected playback mode. Private samples stay on this device. The recipient hears built-in drum sounds and can remix the sequence.',
      ],
      [
        'Can I export individual tracks?',
        'Yes. Song mode exports six WAV files of matching length. The MIDI file carries drum notes and timing, so you can assign sounds in another editor.',
      ],
    ],
  },
} as const
export type ToolSlug = keyof typeof tools
export const toolSlugs = Object.keys(tools) as ToolSlug[]
export function toolFor(slug: string) {
  return toolSlugs.find((key) => key === slug)
}
