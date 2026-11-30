import type { Preview } from '@storybook/svelte-vite';

// The theme every application uses: the design tokens' CSS, and the page's base.
import '../src/theme.css';
import { mondarthPreview } from '../storybook/preview.js';

const shared = mondarthPreview('mondarth');

const preview: Preview = {
  ...shared,
  parameters: {
    ...shared.parameters,
    options: {
      storySort: {
        order: [
          'Foundations',
          ['Introduction', 'Colour', 'Type', 'Spacing', 'Motion', 'Wording', 'Accessibility'],
          'Brand',
          'Layout',
          'Actions',
          'Forms',
          'Overlays',
          'Data',
          'Feedback',
          'Navigation',
        ],
      },
    },
  },
};

export default preview;
