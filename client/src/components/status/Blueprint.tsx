/**
 * Рисунки «чертёж» для страниц ошибок. Линии прорисовываются (stroke-dashoffset, pathLength = 1),
 * стили в styles/status.css. BUILDING повторяет рисунок страницы загрузки в index.html: менять в обоих местах.
 */

interface Line {
  d: string;
  /** Тонкая линия цвета акцента (оси, размеры) */
  accent?: boolean;
  /** Порядок прорисовки */
  at: number;
}

export const BUILDING: Line[] = [
  { d: "M50 18 V150", accent: true, at: 0 },
  { d: "M190 18 V150", accent: true, at: 0.5 },
  { d: "M8 140 H232", at: 1 },
  { d: "M50 140 V64 H190 V140", at: 2 },
  { d: "M38 64 H202", at: 3 },
  { d: "M92 64 V34 H168 V64", at: 4 },
  { d: "M84 34 H176", at: 4.5 },
  { d: "M64 82 H176 V120 H64 Z", at: 5 },
  { d: "M92 82 V120 M120 82 V120 M148 82 V120", at: 6 },
  { d: "M108 44 H152 V56 H108 Z", at: 6.5 },
  { d: "M44 152 L56 146 M50 149 H190 M184 152 L196 146", accent: true, at: 7 },
];

function Lines({ lines }: { lines: Line[] }) {
  return (
    <>
      {lines.map((l, i) => (
        <path
          key={i}
          className={l.accent ? "st-ln st-ln--accent" : "st-ln"}
          style={{ ["--d" as string]: l.at }}
          pathLength={1}
          d={l.d}
        />
      ))}
    </>
  );
}

/** Здание, правая часть которого «оторвалась» по линии обрыва: сервер не отвечает, нет сети, сбой */
export function BrokenBuilding() {
  return (
    <svg className="st-svg st-svg--building" viewBox="0 0 240 160" aria-hidden="true">
      <defs>
        <clipPath id="st-left">
          <path d="M-20 -20 H143 L136 70 L150 84 L140 180 H-20 Z" />
        </clipPath>
        <clipPath id="st-right">
          <path d="M143 -20 H260 V180 H140 L150 84 L136 70 Z" />
        </clipPath>
      </defs>
      <g clipPath="url(#st-left)">
        <Lines lines={BUILDING} />
      </g>
      <g className="st-drift" clipPath="url(#st-right)">
        <Lines lines={BUILDING} />
      </g>
      {/* Линия обрыва, как на чертеже */}
      <path className="st-break" pathLength={1} d="M143 6 L136 70 L150 84 L140 156" />
    </svg>
  );
}

/** Крупная «404» с выносными и размерными линиями */
export function Drawing404() {
  return (
    <svg className="st-svg st-svg--404" viewBox="0 0 360 190" aria-hidden="true">
      <path className="st-ln st-ln--accent" style={{ ["--d" as string]: 0 }} pathLength={1} d="M40 12 V170" />
      <path className="st-ln st-ln--accent" style={{ ["--d" as string]: 0.5 }} pathLength={1} d="M320 12 V170" />
      <path
        className="st-ln st-ln--accent"
        style={{ ["--d" as string]: 1.5 }}
        pathLength={1}
        d="M34 28 L46 20 M40 24 H320 M314 28 L326 20"
      />
      <path className="st-ln st-ln--accent" style={{ ["--d" as string]: 2 }} pathLength={1} d="M296 52 H350 M296 164 H350" />
      <path
        className="st-ln st-ln--accent"
        style={{ ["--d" as string]: 2.5 }}
        pathLength={1}
        d="M337 56 L347 48 M342 52 V164 M337 168 L347 160"
      />
      <text className="st-404" x="180" y="164" textAnchor="middle">
        404
      </text>
      <path className="st-ln" style={{ ["--d" as string]: 3 }} pathLength={1} d="M12 176 H348" />
    </svg>
  );
}
