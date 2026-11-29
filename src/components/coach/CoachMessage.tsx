import Link from "next/link";
import { workoutActionLink } from "@/lib/coach/workout-action";
import KivoAvatar from "./KivoAvatar";
import type { ChatEntry } from "./conversation-state";
export default function CoachMessage({ entry }: { entry: ChatEntry }) {
  const action =
    entry.role === "coach"
      ? workoutActionLink(entry.response?.workoutAction ?? entry.restoredWorkoutAction)
      : null;
  return (
    <div className={`bubble ${entry.role}`}>
      <span className="chatSpeaker">
        {entry.role === "user" ? (
          "You"
        ) : (
          <>
            <KivoAvatar decorative />
            <span>Kivo · {entry.response?.mode === "live" ? "Live AI" : "Guidance"}</span>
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
