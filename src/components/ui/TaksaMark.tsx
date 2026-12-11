interface TaksaMarkProps {
  size?: number;
  monochrome?: boolean;
  className?: string;
}

export function TaksaMark({ size = 24, monochrome = false, className = '' }: TaksaMarkProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 256 256"
      width={size}
      height={size}
      aria-hidden="true"
      className={className}
    >
      <path fill="currentColor" d="M24 32 H136 L84 84 H24 Z" />
      <path fill={monochrome ? 'currentColor' : '#8538FD'} d="M172 32 H232 V84 H120 Z" />
      <path fill="currentColor" d="M102 110 H154 V224 H102 Z" />
    </svg>
  );
}
