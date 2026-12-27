"use client";

import { useParams } from "next/navigation";
import { GuestApp } from "../../components/guest/GuestApp";

/** What a guest sees after scanning the QR code on a table. No sign-in: the QR code itself opens the visit. */
export default function GuestPage() {
  const { token } = useParams<{ token: string }>();
  return <GuestApp qr={decodeURIComponent(token)} />;
}
