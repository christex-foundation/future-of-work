import { prisma } from '@/prisma';

interface LikeUpdateResult<TRecord> {
  readonly likesIncremented: boolean;
  readonly updatedData: TRecord;
}

interface StoredLike {
  readonly id: string;
  readonly date: number;
}

export async function updateLike(
  model: 'poW',
  itemId: string,
  userId: string,
): Promise<LikeUpdateResult<Awaited<ReturnType<typeof prisma.poW.update>>>> {
  if (model !== 'poW') {
    throw new Error('Unsupported like target');
  }

  const result = await prisma.poW.findFirst({
    where: {
      id: itemId,
    },
  });

  const resLikes = (result?.like ?? []) as unknown as StoredLike[];
  const alreadyLiked = resLikes.some((like) => like?.id === userId);
  const newLikes = alreadyLiked
    ? resLikes.filter((like) => like.id !== userId)
    : [
        ...resLikes,
        {
          id: userId,
          date: Date.now(),
        },
      ];

  const likeCount = newLikes.length;
  const updateLike = await prisma.poW.update({
    where: {
      id: itemId,
    },
    data: {
      like: JSON.parse(JSON.stringify(newLikes)),
      likeCount,
    },
  });

  return {
    likesIncremented: likeCount > (result?.likeCount || 0),
    updatedData: updateLike,
  };
}
