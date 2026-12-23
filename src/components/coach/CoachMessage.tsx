import Link from "next/link";
import { workoutActionLink } from "@/lib/coach/workout-action";
import KivoAvatar from "./KivoAvatar";
import type { ChatEntry } from "./conversation-state";
export default function CoachMessage({ entry }: { entry: ChatEntry }) {
  const action =
    entry.role === "coach"
      ? workoutActionLink(entry.response?.workoutAction ?? entry.restoredWorkoutAction)
      : null;
  // Safety, off-topic and error replies are fixed text rather than generated.
  const prewritten =
    entry.role === "coach" &&
    (entry.response?.mode === "policy" || entry.response?.mode === "unavailable");
  return (
    <div className={`bubble ${entry.role}`}>
      <span className="chatSpeaker">
        {entry.role === "user" ? (
          "You"
        ) : (
          <>
            <KivoAvatar decorative />
            <span>Kivo</span>
            {prewritten && <span className="pill">Pre-written reply</span>}
          </>
        )}
      </span>
      <p className="messageText">{entry.text}</p>
      {action && (
        <Link className="textbutton" href={action.href}>
          {entry.restoredWorkoutAction && "Current training · "}
          {action.label} →
        </Link>
      )}
    </div>
  );
}
