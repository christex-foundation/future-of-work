import { prisma } from '@/prisma';

interface LikeUpdateResult<TRecord> {
  readonly likesIncremented: boolean;
  readonly updatedData: TRecord;
}

export async function updateLike(
  model: 'submission' | 'poW',
  itemId: string,
  userId: string,
): Promise<
  LikeUpdateResult<
    Awaited<
      ReturnType<typeof prisma.submission.update | typeof prisma.poW.update>
    >
  >
> {
  let result;

  if (model === 'submission') {
    result = await prisma.submission.findFirst({
      where: {
        id: itemId,
      },
    });
  } else {
    result = await prisma.poW.findFirst({
      where: {
        id: itemId,
      },
    });
  }

  let newLikes = [];
  const resLikes = result?.like as {
    id: string;
    date: number;
  }[];

  if (resLikes?.length > 0) {
    const like = resLikes.find((e) => e?.id === userId);
    if (like) {
      newLikes = resLikes.filter((e) => e.id !== userId);
    } else {
      newLikes = [
        ...resLikes,
        {
          id: userId,
          date: Date.now(),
        },
      ];
    }
  } else {
    newLikes = [
      {
        id: userId,
        date: Date.now(),
      },
    ];
  }

  const likeCount = newLikes.length;

  let updateLike;

  if (model === 'submission') {
    updateLike = await prisma.submission.update({
      where: {
        id: itemId,
      },
      data: {
        like: newLikes,
        likeCount,
      },
    });
  } else {
    updateLike = await prisma.poW.update({
      where: {
        id: itemId,
      },
      data: {
        like: newLikes,
        likeCount,
      },
    });
  }

  return {
    likesIncremented: likeCount > (result?.likeCount || 0),
    updatedData: updateLike,
  };
}
