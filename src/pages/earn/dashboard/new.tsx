import { withSponsorGssp } from '@/features/auth/utils/require-sponsor-page';
import { ListingBuilder } from '@/features/listing-builder/components/ListingBuilder';

function NewListing() {
  return <ListingBuilder route="new" />;
}

export const getServerSideProps = withSponsorGssp();

export default NewListing;
