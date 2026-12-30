"use client";

import { Suspense } from "react";
import MessagesView from "../../components/MessagesView";

export default function Page() {
  return (
    <Suspense fallback={null}>
      <MessagesView />
    </Suspense>
  );
}
