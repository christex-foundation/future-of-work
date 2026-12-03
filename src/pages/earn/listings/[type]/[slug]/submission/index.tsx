import type { GetServerSideProps, NextPage } from 'next';

const Bounty: NextPage = () => {
  return null;
};

export const getServerSideProps: GetServerSideProps = async (context) => {
  const { slug, type } = context.params as { slug: string; type: string };
  if (type === 'grants') {
    return { notFound: true };
  }

  return {
    redirect: {
      destination: `/earn/listing/${slug}/submission/`,
      permanent: true,
    },
  };
};

export default Bounty;
