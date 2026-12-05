import { withSponsorGssp } from '@/features/auth/utils/require-sponsor-page';
import { ListingBuilder } from '@/features/listing-builder/components/ListingBuilder';

interface Props {
  slug: string;
}

function EditBounty({ slug }: Props) {
  return <ListingBuilder route="duplicate" slug={slug} />;
}

export const getServerSideProps = withSponsorGssp(async (context) => {
  const { slug } = context.query;
  return {
    props: { slug },
  };
});

export default EditBounty;
