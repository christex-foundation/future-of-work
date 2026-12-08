import { queryOptions } from '@tanstack/react-query';

import type { SubmissionWithUser } from '@/interface/submission';
import { api } from '@/lib/api';

const fetchSubmissions = async (
  slug: string,
): Promise<SubmissionWithUser[]> => {
  const { data } = await api.get(`/api/sponsor-dashboard/${slug}/submissions`);
  return data;
};

export const submissionsQuery = (slug: string) =>
  queryOptions({
    queryKey: ['sponsor-submissions', slug],
    queryFn: () => fetchSubmissions(slug),
    enabled: !!slug,
  });
