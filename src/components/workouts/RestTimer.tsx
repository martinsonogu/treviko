import { formatRest, restExtensionSeconds } from "@/lib/workouts/rest-timer";

export default function RestTimer({
  remaining,
  after,
  finished = false,
  onSkip,
  onExtend,
}: {
  remaining: number;
  after: string;
  finished?: boolean;
  onSkip: () => void;
  onExtend: () => void;
}) {
  if (finished)
    return (
      <section className="notice restTimer" aria-label="Rest timer">
        <p>
          <strong>Rest over</strong> · ready for your next set.
        </p>
      </section>
    );
  return (
    <section className="notice restTimer" aria-label="Rest timer">
      <p>
        <strong role="timer" aria-label={`Rest, ${remaining} seconds left`}>
          Rest {formatRest(remaining)}
        </strong>{" "}
        · after {after}
      </p>
      <div className="chips">
        <button type="button" className="chip" onClick={onExtend}>
          +{restExtensionSeconds}s
        </button>
        <button type="button" className="textbutton" onClick={onSkip}>
          Skip rest
        </button>
      </div>
    </section>
  );
}
