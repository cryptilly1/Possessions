/**
 * The moon over the House. It belongs to the top of the page and scrolls away with it, so it never sits behind
 * the text below. Every so often it turns to blood, and while it is red it bleeds.
 */
export function HouseMoon() {
  return (
    <div aria-hidden className="house-moon pointer-events-none absolute right-2 top-0 hidden sm:block md:right-6">
      <div className="moon">
        <span className="moon-drip moon-drip-a" />
        <span className="moon-drip moon-drip-b" />
        <span className="moon-drip moon-drip-c" />
      </div>
      <svg viewBox="0 0 300 200" className="house-moon-branch" focusable="false">
        <g stroke="#05040a" strokeWidth="5" strokeLinecap="round" fill="none">
          <path d="M300 30 C250 40 200 60 150 100 M210 55 L170 20 M170 82 L130 70 M150 100 L110 130 M185 70 L215 100" />
        </g>
        <g fill="#05040a">
          <ellipse cx="205" cy="52" rx="10" ry="7" />
          <path d="M214 49 l12 3 l-12 3 Z" />
          <circle cx="198" cy="48" r="5" />
        </g>
      </svg>
    </div>
  );
}
