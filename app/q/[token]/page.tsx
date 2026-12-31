import { Suspense } from "react";
import { GuestApp } from "../../components/guest/GuestApp";

async function Guest({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return <GuestApp qr={decodeURIComponent(token)} />;
}

/** What a guest sees after scanning the QR code on a table. No sign-in: the QR code itself opens the visit. */
export default function GuestPage({ params }: { params: Promise<{ token: string }> }) {
  // The token is only known when somebody opens the page, so it is read inside a loading boundary.
  return (
    <Suspense fallback={null}>
      <Guest params={params} />
    </Suspense>
  );
}
