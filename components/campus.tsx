/** A drawing of a school building for the front page. */
export function Campus() {
  const columns = [168, 200, 232, 264];
  const windows = [36, 72, 108, 316, 352, 388];
  return (
    <svg className="campus" viewBox="0 0 440 220" aria-hidden="true">
      <circle cx="372" cy="46" r="22" fill="#f5c542" />
      <path d="M0 206c70-40 130-30 220-26s160-20 220 6v34H0z" fill="#2f57b3" />
      <path d="M20 92h140v112H20zM280 92h140v112H280z" fill="#e4eafa" />
      <path d="M12 82h148v12H12zM280 82h148v12H280z" fill="#a9bbea" />
      {windows.map((x) => [106, 156].map((y) => (
        <g key={`${x}-${y}`}><path d={`M${x} ${y}h20v30h-20z`} fill="#1d3f8f" /><path d={`M${x} ${y}h20v10h-20z`} fill="#6f8fdc" /></g>
      )))}
      <path d="M150 88h140v116H150z" fill="#fff" />
      <path d="M140 88 220 40l80 48z" fill="#fff" />
      <path d="M160 82 220 47l60 35z" fill="#c9d5f5" />
      <circle cx="220" cy="68" r="9" fill="#1d3f8f" /><path d="M220 62v6h5" stroke="#fff" strokeWidth="2" fill="none" />
      <path d="M150 88h140v8H150z" fill="#a9bbea" />
      <path d="M208 142h24v62h-24z" fill="#15306e" /><path d="M219 142h2v62h-2z" fill="#6f8fdc" />
      {columns.map((x) => <g key={x}><path d={`M${x} 96h10v102h-10z`} fill="#e4eafa" /><path d={`M${x + 7} 96h3v102h-3z`} fill="#a9bbea" /></g>)}
      <path d="M144 198h152v6H144zM136 204h168v7H136z" fill="#c9d5f5" />
      <path d="M219 14h2v28h-2z" fill="#e4eafa" /><path d="M221 14c8-3 12 3 22 0v12c-10 3-14-3-22 0z" fill="#f5c542" />
      <path d="M0 211h440v9H0z" fill="#15306e" />
    </svg>
  );
}
