interface ParallaxLogoProps {
  size?: number;
  className?: string;
}

export function ParallaxLogo({ size = 36, className = "" }: ParallaxLogoProps) {
  return (
    /* eslint-disable-next-line @next/next/no-img-element */
    <img
      src="/parallax-logo.png?v=4"
      alt="Parallax"
      width={size}
      height={size}
      style={{ width: size, height: size }}
      className={`shrink-0 rounded-[22%] object-contain select-none ${className}`}
    />
  );
}
