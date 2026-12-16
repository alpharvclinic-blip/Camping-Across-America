interface CategoryPinProps {
  color: string;
  size?: number;
  muted?: boolean;
}

export default function CategoryPin({ color, size = 26, muted = false }: CategoryPinProps) {
  return (
    <svg
      className="category-pin-svg"
      width={size}
      height={Math.round(size * 1.27)}
      viewBox="0 0 24 30"
      aria-hidden="true"
      style={{ opacity: muted ? 0.55 : 1 }}
    >
      <path
        d="M12 1.8C6.7 1.8 2.5 5.9 2.5 11.2c0 6.2 7 13.4 8.6 15.2.5.5 1.3.5 1.8 0 1.6-1.8 8.6-9 8.6-15.2 0-5.3-4.2-9.4-9.5-9.4Z"
        fill={color}
        stroke="#FFFDF8"
        strokeWidth="2"
      />
      <circle cx="12" cy="11" r="3.3" fill="#FFFDF8" fillOpacity="0.94" />
    </svg>
  );
}
