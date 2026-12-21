export default function Logo({ size = 40 }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      role="img"
      aria-label="Mapa de Falas"
    >
      <path
        d="M24 45C24 45 9 30 9 19a15 15 0 0 1 30 0c0 11-15 26-15 26z"
        fill="#FB7185"
      />
      <rect x="16.5" y="16" width="3" height="7" rx="1.5" fill="#130B17" />
      <rect x="22.5" y="12" width="3" height="15" rx="1.5" fill="#130B17" />
      <rect x="28.5" y="14.5" width="3" height="10" rx="1.5" fill="#130B17" />
    </svg>
  );
}
