const paths = {
  download: "M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5",
  moon: "M20.5 14A9 9 0 0 1 10 3.5 9 9 0 1 0 20.5 14Z",
  sun: "M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5",
  reset: "M3 4v6h6M3 10a9 9 0 1 1 1 7",
  clear: "M4 6h16M9 6V3h6v3M6 6l1 15h10l1-15m-8 4v7m4-7v7",
  terminal: "m4 6 6 6-6 6m9 0h7",
  up: "M12 20V4m-7 7 7-7 7 7",
  external: "M5 19 19 5M6 5h13v13",
  edit: "m4 15 12-12 5 5-12 12-6 1zm10-10 5 5",
};

export function Icon(props: { name: keyof typeof paths; size?: number }) {
  return (
    <svg
      width={props.size ?? 18}
      height={props.size ?? 18}
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="1.8"
      stroke-linecap="round"
      stroke-linejoin="round"
    >
      <path d={paths[props.name]} />
    </svg>
  );
}
