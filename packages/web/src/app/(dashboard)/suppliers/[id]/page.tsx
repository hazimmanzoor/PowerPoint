import { PartyAccount } from '@/components/party-account';

export default async function SupplierPage({ params }: { params: Promise<{ id: string }> }) {
  return <PartyAccount kind="supplier" id={(await params).id} />;
}
