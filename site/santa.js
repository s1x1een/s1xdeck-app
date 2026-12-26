// Draws public/santa.svg: the sleigh with Santa and three galloping reindeer. After a change: node site/santa.js
const fs = require("fs");
const leg = (cls, x, y, back, d) => `<g class="${cls}" style="transform-origin:${x}px ${y}px;animation-delay:${d}s"><path d="M${x} ${y}q-3 12 0 25" stroke="${back ? "#5f3417" : "#8a4e26"}" stroke-width="9"/><g class="${cls === "vor" ? "schienv" : "schienh"}" style="transform-origin:${x}px ${y + 24}px;animation-delay:${d}s"><path d="M${x} ${y + 24}q2 11 1 22" stroke="${back ? "#5f3417" : "#8a4e26"}" stroke-width="5.6"/><path d="M${x + 1} ${y + 44}v3.5" stroke="#2a1a12" stroke-width="7.6"/></g></g>`;
const tier = (x, y, d, rot) => `<g transform="translate(${x} ${y})"><g class="tier" style="animation-delay:${d}s">
${leg("hint", 45, 68, 1, d - .09)}${leg("vor", 95, 68, 1, d - .09)}
<path d="M30 58C20 54 15 45 19 41c7-1 14 6 17 14Z" fill="#f3e3cf"/>
<path d="M112 13C107 1 98-7 92-20M104-3C98-5 91-3 87 2M98-10c2-6 1-11-1-16" stroke="#b98f5c" stroke-width="3.6"/>
<path d="M27 60C28 44 50 43 70 45c15 1 22-5 30-13 5-6 8-11 10-17l17 13c-3 14-5 30-13 41-8 10-24 14-44 13-21 0-43-4-43-22Z" fill="url(#fell)"/>
<path d="M44 78c18 5 38 5 54-1 7-3 13-8 15-15 1 12-8 20-25 22-16 2-33 0-44-6Z" fill="#e2b184"/>
<path d="M110 17c-9-7-18-8-21-5 4 8 12 12 21 11Z" fill="#7a4320"/><path d="M107 18c-5-3-10-4-13-3 3 4 8 6 13 6Z" fill="#e9b8a0"/>
<path d="M108 14c6-6 19-5 28 3 7 6 17 7 19 13 1 6-8 10-20 9-13 0-25-1-28-10-2-5-2-11 1-15Z" fill="url(#fell)"/>
<path d="M133 39c10 1 21-1 22-8-1-4-6-6-11-8-1 7-6 12-13 13Z" fill="#e2b184"/><path d="M137 34c4 2 9 1 12-1" stroke="#5a2f16" stroke-width="1.6"/>
<circle cx="127" cy="20" r="3" fill="#1d120c"/><circle cx="128.1" cy="18.9" r="1" fill="#fff"/><path d="M121 14c3-2 7-2 9 0" stroke="#5a2f16" stroke-width="1.7"/>
${rot ? `<circle class="nase" cx="154" cy="28" r="15" fill="url(#schein)"/><circle cx="154" cy="28" r="5.2" fill="#ff2b3e"/><circle cx="152.4" cy="26.2" r="1.5" fill="#fff" opacity=".85"/>` : `<ellipse cx="154" cy="28" rx="4.4" ry="3.8" fill="#24140d"/>`}
<path d="M115 13C117 0 124-6 124-20M118 1c6-2 11-1 15 3M122-10c4-3 8-4 12-3" stroke="#e3c08c" stroke-width="3.8"/>
<path d="M62 44c-3 13-2 27 2 39M66 60c18 3 34 0 48-6" stroke="#d3182f" stroke-width="5"/><path d="M102 32c3 10 11 16 21 16" stroke="#d3182f" stroke-width="6.5"/>
${[[104, 39], [111, 45.4], [119, 49]].map(([a, b]) => `<circle cx="${a}" cy="${b}" r="3.3" fill="url(#gold)"/>`).join("")}<circle cx="63" cy="60" r="3.6" fill="url(#gold)"/>
${leg("hint", 38, 70, 0, d)}${leg("vor", 102, 70, 0, d)}</g></g>`;
const paket = (x, y, w, h, c, b, r = 0) => `<g transform="translate(${x} ${y}) rotate(${r})"><rect width="${w}" height="${h}" rx="2.5" fill="${c}"/><path d="M${w / 2} 0v${h}M0 ${h * .42}h${w}" stroke="${b}" stroke-width="4"/><path d="M${w / 2} 0c-9-10-15-3-8 0Zm0 0c9-10 15-3 8 0Z" fill="${b}"/></g>`;
const stern = (x, y, s, d) => `<path class="stern" style="transform-origin:${x}px ${y}px;animation-delay:${d}s" d="M${x} ${y - s}q${s * .16} ${s * .84} ${s} ${s}q${-s * .84} ${s * .16} ${-s} ${s}q${-s * .16} ${-s * .84} ${-s} ${-s}q${s * .84} ${-s * .16} ${s} ${-s}Z" fill="#ffe9a8"/>`;
const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-130 0 1030 250" fill="none" stroke-linecap="round" stroke-linejoin="round">
<style>
.tier{transform-origin:80px 62px;animation:sprung .62s ease-in-out infinite}.vor,.hint,.schienv,.schienh,.stern,.nase,.winkt,.zipfel,.schlitten,.leine{animation:.62s ease-in-out infinite}
.vor{animation-name:vor}.schienv{animation-name:schienv}.hint{animation-name:hint}.schienh{animation-name:schienh}
@keyframes sprung{0%,to{transform:translateY(0) rotate(-3.5deg)}50%{transform:translateY(-9px) rotate(4deg)}}
@keyframes vor{0%,to{transform:rotate(-62deg)}30%{transform:rotate(-20deg)}55%{transform:rotate(38deg)}78%{transform:rotate(-14deg)}}
@keyframes schienv{0%,to{transform:rotate(8deg)}30%{transform:rotate(4deg)}55%{transform:rotate(30deg)}78%{transform:rotate(92deg)}}
@keyframes hint{0%,to{transform:rotate(52deg)}28%{transform:rotate(8deg)}52%{transform:rotate(-44deg)}78%{transform:rotate(6deg)}}
@keyframes schienh{0%,to{transform:rotate(14deg)}28%{transform:rotate(66deg)}52%{transform:rotate(26deg)}78%{transform:rotate(2deg)}}
.schlitten{transform-origin:150px 200px;animation-name:wiege;animation-duration:1.24s}@keyframes wiege{0%,to{transform:rotate(-1.6deg)}50%{transform:translateY(-5px) rotate(1.4deg)}}
.winkt{transform-origin:131px 113px;animation-name:winkt;animation-duration:.7s}@keyframes winkt{0%,to{transform:rotate(-12deg)}50%{transform:rotate(24deg)}}
.zipfel{transform-origin:143px 45px;animation-name:zipfel;animation-duration:.5s}@keyframes zipfel{0%,to{transform:rotate(-7deg)}50%{transform:rotate(9deg)}}
.stern{animation-name:stern;animation-duration:1.5s;opacity:0}@keyframes stern{0%{opacity:0;transform:translateX(60px) scale(.2) rotate(0)}30%{opacity:1}to{opacity:0;transform:translateX(-60px) scale(1.15) rotate(90deg)}}
.schweif{animation:schweif 1.1s ease-in-out infinite}@keyframes schweif{50%{opacity:.45;transform:translateY(7px)}}
.nase{transform-origin:154px 28px;animation-name:nase;animation-duration:1.1s}@keyframes nase{50%{transform:scale(1.35);opacity:.65}}
@media (prefers-reduced-motion:reduce){*{animation:none!important}.stern{opacity:.8}}
</style>
<defs><linearGradient id="fell" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#b8703a"/><stop offset="1" stop-color="#7f4622"/></linearGradient><linearGradient id="gold" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#ffe89a"/><stop offset="1" stop-color="#d99a22"/></linearGradient><linearGradient id="lack" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#f0334b"/><stop offset="1" stop-color="#93091d"/></linearGradient><linearGradient id="mantel" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#f2364c"/><stop offset="1" stop-color="#b30f26"/></linearGradient><linearGradient id="staub" gradientUnits="userSpaceOnUse" x1="40" y1="0" x2="-120" y2="0"><stop stop-color="#ffe9a8" stop-opacity=".75"/><stop offset="1" stop-color="#ffe9a8" stop-opacity="0"/></linearGradient><radialGradient id="schein"><stop stop-color="#ff5563" stop-opacity=".8"/><stop offset="1" stop-color="#ff3344" stop-opacity="0"/></radialGradient></defs>
${Array.from({ length: 26 }, (_, i) => stern(20 - i * 37 % 120, 92 + i * 53 % 132, 6 + i * 7 % 9, -(i * .37 % 1.5).toFixed(2))).join("")}<path class="schweif" d="M44 216C-10 216-30 190-120 206" stroke="url(#staub)" stroke-width="7"/><path class="schweif" d="M24 150C-20 150-50 128-110 140" stroke="url(#staub)" stroke-width="4"/>
<g class="schlitten">
<path d="M84 196v18M196 196v18" stroke="#b77c17" stroke-width="6"/><path d="M58 217h160c26 0 44-13 43-33-1-12-15-14-17-4" stroke="url(#gold)" stroke-width="7"/>
${paket(36, 84, 30, 30, "#7c3fe0", "#ffe08a", -16)}${paket(66, 70, 28, 36, "#2f6fe0", "#fff", 6)}
<path d="M47 158C30 118 40 92 66 90c10-1 16 4 26 2 24 2 32 34 24 68Z" fill="#a8763f"/><path d="M58 104c14 8 34 8 50 0" stroke="#7d5427" stroke-width="5"/><path d="M60 118c-4 12-4 22-1 32M100 116c4 10 5 22 3 34" stroke="#8d6131" stroke-width="3"/>
<path d="M112 168c-6-38 6-66 32-66s41 26 38 66Z" fill="url(#mantel)"/><path d="M151 103c5 20 6 42 4 64" stroke="#fff" stroke-width="9"/><path d="M112 146c22 8 50 8 71 1" stroke="#22161a" stroke-width="9"/><rect x="146" y="143" width="15" height="13" rx="2.5" stroke="url(#gold)" stroke-width="3.6"/>
<g class="winkt"><path d="M131 113C114 112 99 104 88 90" stroke="url(#mantel)" stroke-width="16"/><path d="M90 93l-6-8" stroke="#fff" stroke-width="17"/><path d="M72 78c-6-9 1-17 8-13 3-8 14-5 13 5-1 10-14 16-21 8Z" fill="#1c9a58"/></g>
<circle cx="152" cy="74" r="18" fill="#f7c9a6"/><circle cx="163" cy="80" r="4.500" fill="#f09a8c" opacity=".8"/>
<path d="M132 70c-4 26 6 42 24 42 15 0 22-16 17-33-5 5-11 4-15 1-8 4-20 2-26-10Z" fill="#fff"/><path d="M138 86c2 10 8 17 16 20M150 90c1 6 4 11 8 13" stroke="#dfe6ee" stroke-width="2"/>
<path d="M155 82c5-4 12-3 18 2-6 5-13 5-18-2Zm0 0c-6-3-12-1-16 4 6 4 12 2 16-4Z" fill="#f4f7fb"/><circle cx="168" cy="77" r="3.900" fill="#ee9b86"/>
<circle cx="162" cy="69" r="2.200" fill="#23170f"/><path d="M157 63c3-2 6-2 8 0" stroke="#fff" stroke-width="3"/>
<g class="zipfel"><path d="M133 60C128 36 146 22 158 34c-10-2-14 2-10 6 10 4 18 10 22 18Z" fill="url(#mantel)"/><path d="M134 56C126 40 120 34 110 34c4-14 20-20 34-8Z" fill="url(#mantel)"/><circle cx="109" cy="33" r="8.500" fill="#fff"/></g>
<path d="M133 63c10-7 27-9 38-3" stroke="#fff" stroke-width="10.500"/>
<path d="M22 100c-10-2-15 8-8 14 5 4 8 10 10 22 5 34 18 62 56 62h122c32 0 52-16 52-42 0-15-14-22-23-14-8 7-2 18 6 15 1 12-11 17-25 13-22-6-38-12-60-14-36-4-74 4-92-16-10-11-16-36-38-40Z" fill="url(#lack)"/>
<path d="M22 100c22 4 28 29 38 40 18 20 56 12 92 16 22 2 38 8 60 14 14 4 26-1 25-13-8 3-14-8-6-15 9-8 23-1 23 14" stroke="url(#gold)" stroke-width="6"/>
<path d="M48 172c12 14 24 16 40 16h110c16 0 28-4 34-12" stroke="#ffb3be" stroke-width="2.500" opacity=".55"/><g stroke="url(#gold)" stroke-width="2.800"><path d="M118 166v20M109.500 171l17 10M109.500 181l17-10"/></g>
<path d="M166 122c14 0 26 2 38 6" stroke="url(#mantel)" stroke-width="16"/><path d="M200 126.500l7 2.500" stroke="#fff" stroke-width="17"/><path d="M212 124c8-2 13 5 10 11-3 5-12 5-15 0-2-5 0-10 5-11Z" fill="#1c9a58"/>
</g>
<g class="leine" stroke="#5d2a12" stroke-width="3"><path d="M219 131C300 168 330 128 372 134M219 131C400 190 500 120 566 126M219 131C480 206 660 116 748 118"/></g>
${tier(300, 78, 0)}${tier(494, 70, -.2)}${tier(686, 62, -.41, 1)}
</svg>`;
fs.writeFileSync(__dirname + "/public/santa.svg", svg.replace(/\n/g, ""));
