import { useState } from "react";
import { coverCandidates } from "@/lib/steam-cover-urls";
import { cn } from "@/lib/utils";

interface CoverProps {
  url: string;
  title: string;
  className: string;
  onFailure?: () => void;
}

export function GameCover(props: CoverProps) {
  return <CoverImage key={props.url} {...props} />;
}

function CoverImage({ url, title, className, onFailure }: CoverProps) {
  const [index, setIndex] = useState(0);
  const [wide, setWide] = useState(false);
  const candidates = coverCandidates(url);
  const current = candidates[index];
  if (!current) return <div aria-hidden="true" className={cn(
    "flex shrink-0 items-center justify-center bg-muted font-mono text-2xl text-muted-foreground", className,
  )}>{title.charAt(0).toUpperCase()}</div>;
  return (
    <div className={cn("relative shrink-0 overflow-hidden bg-muted", className)}>
      {wide && <img src={current} alt="" aria-hidden="true" referrerPolicy="no-referrer"
        className="absolute inset-0 size-full scale-110 object-cover opacity-50 blur-md" />}
      <img src={current} alt="" loading="lazy" decoding="async" referrerPolicy="no-referrer"
        data-testid="game-cover" className="relative size-full object-contain"
        onLoad={(event) => setWide(event.currentTarget.naturalWidth > event.currentTarget.naturalHeight)}
        onError={() => {
          setWide(false);
          if (index + 1 >= candidates.length) onFailure?.();
          setIndex((previous) => previous + 1);
        }} />
    </div>
  );
}
