import { PartyAccount } from '@/components/party-account';

export default async function CustomerPage({ params }: { params: Promise<{ id: string }> }) {
  return <PartyAccount kind="customer" id={(await params).id} />;
}
