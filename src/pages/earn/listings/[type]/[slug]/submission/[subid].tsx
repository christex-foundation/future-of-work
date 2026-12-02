import type { GetServerSideProps } from 'next';

const Sumbissions = () => {
  return null;
};

export const getServerSideProps: GetServerSideProps = async (context) => {
  const { subid, type } = context.query;
  if (type === 'grants') {
    return { notFound: true };
  }
  return {
    redirect: {
      destination: `/earn/feed/submission/${subid}/`,
      permanent: true,
    },
  };
};

export default Sumbissions;
