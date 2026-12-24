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
      <section className="restTimer" aria-label="Rest timer">
        <p>
          <strong>Rest over</strong> <span className="restAfter">Ready for your next set</span>
        </p>
      </section>
    );
  return (
    <section className="restTimer" aria-label="Rest timer">
      <p>
        <strong role="timer" aria-label={`Rest, ${remaining} seconds left`}>
          Rest {formatRest(remaining)}
        </strong>{" "}
        <span className="restAfter">after {after}</span>
      </p>
      <button type="button" className="chip" onClick={onExtend}>
        +{restExtensionSeconds}s
      </button>
      <button type="button" className="textbutton" onClick={onSkip}>
        Skip rest
      </button>
    </section>
  );
}
