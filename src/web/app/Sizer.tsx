interface SizerProps {
  of: string[];
}

export const Sizer = ({ of }: SizerProps) => (
  <span aria-hidden className="invisible block h-0 font-normal">
    {of.map((s) => (
      <span key={s} className="block">
        {s}
      </span>
    ))}
  </span>
);
