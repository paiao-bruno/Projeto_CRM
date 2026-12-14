import { dataVizTones, hexToRgba } from "@/lib/data-visualization-palette";

type ChartSliceGradientsProps = {
  uid: string;
  colors: string[];
};

export function ChartSliceGradients({ uid, colors }: ChartSliceGradientsProps) {
  return (
    <defs>
      {colors.map((color, index) => {
        const tones = dataVizTones(color);
        return (
          <linearGradient
            key={`${uid}-slice-${index}`}
            id={`${uid}-slice-${index}`}
            x1="0%"
            y1="0%"
            x2="100%"
            y2="100%"
          >
            <stop offset="0%" stopColor={tones.highlight} />
            <stop offset="42%" stopColor={tones.base} />
            <stop offset="100%" stopColor={tones.deepShadow} />
          </linearGradient>
        );
      })}
      <filter id={`${uid}-pie-depth`} x="-25%" y="-25%" width="150%" height="150%">
        <feDropShadow dx="0" dy="2" stdDeviation="2.4" floodColor="#000000" floodOpacity="0.32" />
        <feDropShadow dx="0" dy="0" stdDeviation="3" floodColor={colors[0] ?? "#FAC70F"} floodOpacity="0.1" />
      </filter>
    </defs>
  );
}

export function chartSliceFill(uid: string, index: number) {
  return `url(#${uid}-slice-${index})`;
}

export function chartPieFilter(uid: string) {
  return `url(#${uid}-pie-depth)`;
}

export function seriesGlow(color: string) {
  return `drop-shadow(0 0 4px ${hexToRgba(color, 0.28)})`;
}
