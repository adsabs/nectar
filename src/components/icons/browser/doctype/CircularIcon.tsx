import { forwardRef, Ref, SVGProps } from 'react';
const icon = (props: SVGProps<SVGSVGElement>, ref: Ref<SVGSVGElement>) => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    width={24}
    height={24}
    viewBox="0 0 24 24"
    fill="none"
    stroke="#0D9488"
    strokeWidth={1.5}
    strokeLinecap="round"
    strokeLinejoin="round"
    className="lucide lucide-square-text-align-middle-left preview-icon"
    ref={ref}
    role="img"
    {...props}
  >
    <rect width={18} height={18} x={3} y={3} rx={2} />
    <path d="M7 10h8" />
    <path d="M7 14h3" />
  </svg>
);
export const CircularIcon = forwardRef(icon);
