import { FaEye } from "react-icons/fa";

/** Shown to people who may look but not change. Says it plainly instead of hiding the buttons without a word. */
export default function ReadOnlyNote({ what }: { what: string }) {
  return (
    <div className="fv-notice d-flex align-items-center gap-2" role="note">
      <FaEye aria-hidden size={13} />
      <span>You can look at {what}, but you cannot change it. Ask the owner or a manager if something must change.</span>
    </div>
  );
}
