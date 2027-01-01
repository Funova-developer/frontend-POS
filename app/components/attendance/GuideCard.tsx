"use client";

import { FaCog, FaHandPointer, FaUsers } from "react-icons/fa";
import Button from "../ui/Button";
import { EmptyState } from "../ui/StateBoxes";

/** What a new owner sees before anyone is added: three plain steps, each with the button that does it. */
export default function GuideCard({ canManage, onTeam, onSetup }: { canManage: boolean; onTeam: () => void; onSetup: () => void }) {
  if (!canManage) return <EmptyState title="No staff yet" description="Ask your manager to add the people who work here. You can mark their day here afterwards." />;
  return (
    <div className="at-guide">
      <h2 className="h5 fw-bold mb-1">Let&apos;s start taking attendance</h2>
      <p className="text-secondary mb-0" style={{ fontSize: "0.9rem" }}>It takes about five minutes. You can change everything later.</p>
      <ol>
        <li><span className="at-step-n">1</span><div className="flex-grow-1"><div className="fw-semibold">Add your team</div><div className="text-secondary" style={{ fontSize: "0.84rem" }}>Write the name of each person who works here. People who already have a login can be added in one click.</div></div><Button leftIcon={<FaUsers />} onClick={onTeam}>Add team</Button></li>
        <li><span className="at-step-n">2</span><div className="flex-grow-1"><div className="fw-semibold">Choose how they punch</div><div className="text-secondary" style={{ fontSize: "0.84rem" }}>A tablet at the counter, a QR code on the wall, the app, or you mark by hand. Not sure? Leave it as it is. You can always mark by hand.</div></div><Button variant="secondary" leftIcon={<FaCog />} onClick={onSetup}>Open setup</Button></li>
        <li><span className="at-step-n">3</span><div className="flex-grow-1"><div className="fw-semibold">Mark the day</div><div className="text-secondary" style={{ fontSize: "0.84rem" }}>Come back here. Tap Present, Half day or Absent next to each name. That is all.</div></div><span className="text-secondary" aria-hidden="true"><FaHandPointer /></span></li>
      </ol>
    </div>
  );
}
