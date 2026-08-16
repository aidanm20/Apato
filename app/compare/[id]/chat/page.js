import { redirect } from 'next/navigation';

export default async function LegacyChatPage({ params }) {
  const { id } = await params;
  redirect(`/compare/${id}/priorities`);
}
