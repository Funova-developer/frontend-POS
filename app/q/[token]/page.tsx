import { GuestApp } from "../../components/guest/GuestApp";

/** What a guest sees after scanning the QR code on a table. No sign-in: the QR code itself opens the visit. */
export default async function GuestPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return <GuestApp qr={decodeURIComponent(token)} />;
}
