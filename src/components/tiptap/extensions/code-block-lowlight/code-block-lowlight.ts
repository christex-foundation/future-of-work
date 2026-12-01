import { CodeBlockLowlight as TiptapCodeBlockLowlight } from '@tiptap/extension-code-block-lowlight';
import { common, createLowlight } from 'lowlight';

export const CodeBlockLowlight = TiptapCodeBlockLowlight.extend({
  addOptions() {
    const parentOptions = this.parent?.();
    if (!parentOptions) {
      throw new Error('CodeBlockLowlight parent options are missing');
    }

    return {
      ...parentOptions,
      lowlight: createLowlight(common),
      defaultLanguage: null,
      HTMLAttributes: {
        class: 'block-node',
      },
    };
  },
});
