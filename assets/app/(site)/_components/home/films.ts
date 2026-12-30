import type { SampleForm } from './sampleData';

export type Film = {
  name: string;
  company: string;
  duration: number;
  summary: string;
  spoken: boolean;
  file: 'workshop' | 'showcase';
  request: SampleForm;
  link: string;
  prompt?: { text: string; at: number; label: string };
  scenes: [at: number, direction: string, portraitDirection?: string][];
};

export const setupStart = 17.94;

export const workshop: Film = {
  name: 'Make It Send',
  company: 'Relay Workshop',
  duration: 60,
  summary:
    'Relay repairs turntables. Today the shop’s Send button needs fixing. Connect the repair form and see what Lena wrote.',
  spoken: true,
  file: 'workshop',
  request: 'relay',
  link: 'Open Lena’s request',
  prompt: {
    text: 'Connect my existing "Turntable repairs" form to Form Delegate.\nUse POST to [your form URL]\n\nKeep the design and validation. Give every field a name and preserve file uploads. If JavaScript handles submission, request JSON and show success only after acceptance.\n\nIf the form is unclear, ask me first. Show me the changes without submitting or publishing.',
    at: 24.8,
    label: 'Read the AI instructions',
  },
  scenes: [
    [
      0,
      'Side A opens with the Make it send sleeve and Relay Workshop’s spinning test record.',
      'The turntable spins at the bottom of the square Side A sleeve.',
    ],
    [
      0.72,
      'The player travels across the spread and settles into the shop’s repair page.',
      'The cover slides away to reveal June’s test on the repair form.',
    ],
    [
      1.58,
      'June’s test is already filled in. Two clicks on Send request leave the repair form unchanged.',
    ],
    [
      5.4,
      'Grooves open from the Send button onto Form Delegate. The account fields fill and June chooses Create account.',
    ],
    [8, 'June follows the confirmation link in the welcome email.'],
    [9.23, 'The account is confirmed. Continue to inbox opens Form Delegate.'],
    [10.47, 'In the empty inbox, June clicks Create form.'],
    [
      13.07,
      'June names the form Turntable repairs and leaves the optional success page blank.',
    ],
    [17.2, 'The second Create form click saves the new form.'],
    [
      setupStart,
      'The form card shows its destination. June chooses Copy AI instructions and the button confirms the copy.',
    ],
    [
      22.67,
      'In the shop’s editor, repair.html is already open. June pastes the instructions into the agent chat and presses Enter.',
    ],
    [
      26.36,
      'The agent reads and edits repair.html. The file is saved. June closes the chat sidebar to see the changes in place.',
      'The agent reads repair.html, edits it in place and saves the file. June closes the chat pane.',
    ],
    [
      29.07,
      'A close view of the inline diff shows POST and the full Form Delegate URL wrapped across two display lines.',
      'In the narrower editor, the diff wraps the form action and its URL over two lines.',
    ],
    [
      31.89,
      'The editor scrolls to the four new field names and the corrected submit button.',
    ],
    [
      35.8,
      'After the owner publishes separately, the browser shows the same repair page at the shop’s example address.',
    ],
    [
      37.57,
      'A later visit shows Lena’s completed request. One click on Send request opens a sweep of record grooves.',
    ],
    [
      39.8,
      'The orange grooves reveal a new request from Lena Ortiz in the Form Delegate inbox.',
      'The disc on the Send button expands into a sweep of record grooves. They reveal Lena’s inquiry in the Form Delegate inbox.',
    ],
    [
      42.23,
      'Lena’s email, her account of the slowing platter and the drive type stay together in the reader.',
      'The sender, her email, the slowing platter and Belt drive share one view.',
    ],
    [47.49, 'An orange stroke picks out Belt drive. June clicks Reply.'],
    [51, 'June’s Mail app opens a blank message addressed to Lena.'],
    [52.33, 'June’s unsent reply appears above her Relay Workshop signature.'],
    [
      57.25,
      'June’s Relay Workshop signature becomes the imprint on Side B. The player spins beside Form Delegate and formdelegate.com.',
      'The imprint from June’s signature stays in place on a second record sleeve. It rises to reveal Form Delegate and formdelegate.com beside the turning vinyl.',
    ],
  ],
};

export const showcase: Film = {
  name: '24 Stems',
  company: 'Stem Club',
  duration: 24,
  summary:
    'A customer chooses two dozen tangerine poppies and a blue gingham bow. Follow the yellow seal into the florist’s inbox.',
  spoken: false,
  file: 'showcase',
  request: 'stems',
  link: 'Open the bouquet inquiry',
  scenes: [
    [
      0,
      'Oversized ink numerals spring up among hand-cut poppies. The letters of “24 STEMS,” bounce into place. “please.” writes itself in blue. Push through a bloom.',
    ],
    [
      4,
      'The poppy closes into a bud on the Stem Club flower shop site. With bea@example.test prefilled under “Your email,” the customer chooses “Poppies” from the Flowers menu on “Build a bouquet.” The bud opens.',
    ],
    [
      6,
      'The customer selects the orange swatch. “Tangerine” appears next to Color and the pink petals turn orange.',
    ],
    [
      8,
      'The customer chooses “24” under Stems. A yellow seal marks the selection. Twenty-three new flowers spring up around the first.',
    ],
    [
      10,
      'Under Finish the customer checks “Blue gingham bow.” A checkered ribbon ties the bunch. The cursor presses “Send inquiry.”',
    ],
    [
      12,
      'The button folds into an envelope. The yellow “24” flies from the form to seal it. The envelope rides the ribbon under the words “Form Delegate delivers the inquiry.” The seal lifts as the envelope opens.',
    ],
    [
      16,
      'The Stem Club inquiry opens in the Form Delegate inbox. The sender is bea@example.test. “Poppies” and “Tangerine” appear. The same “24” lands beside Stems. A tiny bow appears beside “Blue gingham bow.”',
    ],
    [
      18.5,
      'The complete inquiry stays in view with the sender and all four answers together. The ribbon sweeps up from below.',
    ],
    [
      21,
      'Twenty-four poppies bloom around the Form Delegate wordmark. “Every answer. One inbox.” writes itself in blue above a gingham bow.',
    ],
  ],
};
