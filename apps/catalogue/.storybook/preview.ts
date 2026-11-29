import type { Preview } from '@storybook/sveltekit';

// The theme every application uses: the design tokens' CSS, and the page's base.
import '@mondarth/ui/theme.css';
import { mondarthPreview } from '@mondarth/ui/storybook';

const shared = mondarthPreview('catalogue');

const preview: Preview = {
  ...shared,
  parameters: {
    ...shared.parameters,
    options: { storySort: { order: ['Browse'] } },
  },
};

export default preview;
