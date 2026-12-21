const query = window.matchMedia('(max-width: 700px)');

/** Keep in step with the media queries in global.css. */
export const isMobile = () => query.matches;
