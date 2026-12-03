import { type CommentRefType } from '@/prisma/enums';

import { type FeedPostType } from '../types';

export const convertFeedPostTypeToCommentRefType = (
  feedPostType: FeedPostType,
): CommentRefType => {
  switch (feedPostType) {
    case 'submission':
      return 'SUBMISSION';
    case 'pow':
      return 'POW';
  }
};
