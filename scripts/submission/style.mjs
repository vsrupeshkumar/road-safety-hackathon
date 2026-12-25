import { readFileSync } from "node:fs";
const font = (path) => `data:font/woff2;base64,${readFileSync(`node_modules/${path}`).toString("base64")}`;
export const style = () => `
@font-face{font-family:Manrope;src:url(${font("@fontsource-variable/manrope/files/manrope-latin-wght-normal.woff2")});font-weight:200 800}
@font-face{font-family:Manrope;src:url(${font("@fontsource-variable/manrope/files/manrope-latin-ext-wght-normal.woff2")});font-weight:200 800;unicode-range:U+0100-02FF,U+20A0-20CF}
@font-face{font-family:Instrument;src:url(${font("@fontsource/instrument-serif/files/instrument-serif-latin-400-italic.woff2")});font-style:italic}
:root{--navy:#0b1f4d;--navy2:#142c66;--orange:#f25a12;--cream:#fdf1ea;--ink:#141a2e;--mute:#5a6078;--line:#e6d6cb;--green:#1f8a4c}
*{box-sizing:border-box;margin:0;padding:0}
body{font-family:Manrope,sans-serif;color:var(--ink);-webkit-print-color-adjust:exact;print-color-adjust:exact}
em{font-family:Instrument,serif;font-style:italic;font-weight:400;color:var(--orange)}
`;
