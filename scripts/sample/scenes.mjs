// Original artwork for the sample film and the front page. Four flat scenes, one for each spoken line.
// Every scene is 1280 x 720. `p` runs from 0 to 1 while the scene is on screen.
const C = {
  night: "#170a33", deep: "#0f0624", dusk: "#2b1165", plum: "#4a1fa8", violet: "#7441e8", iris: "#a67cf8", lilac: "#cdb5ff", mist: "#e6d9ff", glow: "#faf6ff",
  green: "#19b36b", greenDark: "#0c7a48", greenLight: "#6fe3a8", steel: "#d9ccf7", white: "#fffdf7", box: "#e8a0ee", boxDark: "#a94fc4", yellow: "#ffe14a", skin: "#f2b99b",
};
// Signs, drawn as outlines of Atkinson Hyperlegible Next so the pictures need no font.
const SIGN = {
  station: "M-47 0.4Q-49.5 0.4 -51.4 -0.3Q-53.4 -1 -54.7 -2.2Q-56 -3.5 -56.7 -5.2L-51.6 -7.1Q-51.4 -6.2 -50.7 -5.5Q-50.1 -4.9 -49.1 -4.5Q-48.1 -4.1 -46.9 -4.1Q-45.9 -4.1 -45.1 -4.3Q-44.3 -4.5 -43.8 -5Q-43.2 -5.4 -43.2 -6.3Q-43.2 -7.4 -44.1 -7.9Q-45 -8.4 -46.9 -8.7L-49.5 -9.2Q-51.5 -9.6 -53 -10.4Q-54.5 -11.2 -55.4 -12.5Q-56.2 -13.7 -56.2 -15.5Q-56.2 -17.3 -55.4 -18.6Q-54.5 -19.9 -53.1 -20.8Q-51.7 -21.6 -50.1 -22Q-48.4 -22.4 -46.7 -22.4Q-44.9 -22.4 -43.2 -21.9Q-41.5 -21.4 -40.2 -20.4Q-38.8 -19.3 -38.1 -17.5L-43.2 -15.7Q-43.5 -16.4 -44 -16.9Q-44.6 -17.4 -45.4 -17.7Q-46.2 -18 -47.3 -18Q-48.3 -18 -49 -17.7Q-49.8 -17.5 -50.2 -17.1Q-50.6 -16.6 -50.6 -16Q-50.6 -15.3 -50 -14.8Q-49.4 -14.3 -48.2 -14L-45.3 -13.4Q-42.8 -12.9 -41.1 -12.2Q-39.4 -11.4 -38.5 -10.2Q-37.6 -9 -37.6 -7Q-37.6 -4.7 -38.9 -3Q-40.3 -1.3 -42.4 -0.5Q-44.5 0.4 -47 0.4ZM-28.3 0Q-30.4 0 -31.6 -0.4Q-32.9 -0.7 -33.4 -1.7Q-34 -2.7 -34 -4.7V-12.2H-36.7V-16.4H-34V-20.5H-28.5V-16.4H-25V-12.2H-28.5V-6.2Q-28.5 -5.1 -28.1 -4.7Q-27.6 -4.4 -26.4 -4.4H-25V0ZM-17.4 0.4Q-19 0.4 -20.4 -0.2Q-21.7 -0.8 -22.4 -1.9Q-23.2 -3 -23.2 -4.4Q-23.2 -6.4 -21.8 -7.6Q-20.5 -8.9 -18 -9.5Q-15.6 -10.2 -12.2 -10.4V-10.8Q-12.2 -12.1 -12.9 -12.7Q-13.7 -13.2 -14.9 -13.2Q-15.8 -13.2 -16.6 -12.7Q-17.4 -12.2 -17.6 -11.4L-22.2 -13Q-21.4 -14.6 -19.5 -15.7Q-17.5 -16.9 -14.6 -16.9Q-11 -16.9 -9 -15.3Q-7 -13.7 -7 -10.3V-6.1Q-7 -5 -6.9 -3.8Q-6.8 -2.6 -6.7 -1.6Q-6.6 -0.6 -6.4 0H-11.5L-12.1 -1.9Q-13 -0.6 -14.3 -0.1Q-15.7 0.4 -17.4 0.4ZM-15.4 -3.3Q-14.5 -3.3 -13.7 -3.6Q-13 -3.9 -12.6 -4.6Q-12.2 -5.4 -12.2 -6.7V-7.2Q-15.2 -7 -16.3 -6.4Q-17.5 -5.8 -17.5 -4.9Q-17.5 -4.2 -16.9 -3.7Q-16.3 -3.3 -15.4 -3.3ZM3.4 0Q1.3 0 0 -0.4Q-1.3 -0.7 -1.8 -1.7Q-2.3 -2.7 -2.3 -4.7V-12.2H-5V-16.4H-2.3V-20.5H3.1V-16.4H6.7V-12.2H3.1V-6.2Q3.1 -5.1 3.6 -4.7Q4.1 -4.4 5.3 -4.4H6.7V0ZM11.4 0V-12.3H8.5V-16.4H16.8V0ZM13.8 -19Q12.5 -19 11.6 -19.9Q10.7 -20.8 10.7 -22.1Q10.7 -23.5 11.6 -24.4Q12.5 -25.3 13.8 -25.3Q15.1 -25.3 16 -24.4Q16.9 -23.5 16.9 -22.1Q16.9 -20.8 16 -19.9Q15.1 -19 13.8 -19ZM28.3 0.4Q26.6 0.4 25 -0.1Q23.4 -0.7 22.2 -1.7Q20.9 -2.8 20.2 -4.4Q19.5 -6.1 19.5 -8.3Q19.5 -10.5 20.2 -12.1Q20.9 -13.7 22.2 -14.8Q23.4 -15.8 25 -16.4Q26.6 -16.9 28.3 -16.9Q30.1 -16.9 31.6 -16.4Q33.2 -15.8 34.5 -14.8Q35.7 -13.7 36.4 -12.1Q37.1 -10.5 37.1 -8.3Q37.1 -6.1 36.4 -4.4Q35.7 -2.8 34.5 -1.7Q33.2 -0.7 31.6 -0.1Q30.1 0.4 28.3 0.4ZM28.3 -3.8Q29.3 -3.8 30 -4.3Q30.8 -4.8 31.2 -5.8Q31.6 -6.8 31.6 -8.3Q31.6 -9.8 31.2 -10.8Q30.7 -11.7 30 -12.2Q29.3 -12.7 28.3 -12.7Q27.4 -12.7 26.6 -12.2Q25.9 -11.7 25.5 -10.8Q25 -9.8 25 -8.3Q25 -6.8 25.5 -5.8Q25.9 -4.8 26.6 -4.3Q27.4 -3.8 28.3 -3.8ZM39.7 0V-16.4H44.6L45.2 -14.3Q45.5 -14.8 46.2 -15.4Q47 -16 48 -16.5Q49 -16.9 50.2 -16.9Q52.2 -16.9 53.5 -16.1Q54.7 -15.4 55.2 -14Q55.8 -12.5 55.8 -10.5V0H50.4V-9.3Q50.4 -10.5 50.1 -11.2Q49.9 -12 49.4 -12.3Q48.8 -12.7 48 -12.7Q46.5 -12.7 45.8 -11.6Q45.2 -10.5 45.2 -8.3V0Z",
  gate: "M-96.5 0V-25.4H-88.4L-78.9 -7.9V-25.4H-72.8V0H-80.8L-90.3 -17.4V0ZM-59.5 0.5Q-61.5 0.5 -63.3 -0.2Q-65.1 -0.8 -66.6 -2Q-68 -3.2 -68.8 -5.1Q-69.6 -7 -69.6 -9.5Q-69.6 -12.1 -68.8 -13.9Q-68 -15.8 -66.6 -17Q-65.1 -18.2 -63.3 -18.8Q-61.5 -19.4 -59.5 -19.4Q-57.5 -19.4 -55.7 -18.8Q-53.9 -18.2 -52.4 -17Q-51 -15.8 -50.2 -13.9Q-49.3 -12.1 -49.3 -9.5Q-49.3 -7 -50.2 -5.1Q-51 -3.2 -52.4 -2Q-53.9 -0.8 -55.7 -0.2Q-57.5 0.5 -59.5 0.5ZM-59.5 -4.3Q-58.3 -4.3 -57.5 -4.9Q-56.7 -5.5 -56.2 -6.7Q-55.7 -7.8 -55.7 -9.5Q-55.7 -11.3 -56.2 -12.4Q-56.7 -13.5 -57.6 -14.1Q-58.4 -14.6 -59.5 -14.6Q-60.6 -14.6 -61.4 -14.1Q-62.3 -13.5 -62.8 -12.4Q-63.3 -11.3 -63.3 -9.5Q-63.3 -7.8 -62.8 -6.7Q-62.3 -5.5 -61.4 -4.9Q-60.6 -4.3 -59.5 -4.3ZM-46.3 0V-18.8H-41.4L-40.3 -15.4Q-39.8 -17 -38.8 -17.9Q-37.8 -18.8 -36.4 -19.2Q-35.1 -19.5 -33.7 -19.4V-13.2Q-35.5 -13.5 -37 -13.2Q-38.4 -12.8 -39.2 -11.8Q-40.1 -10.8 -40.1 -8.9V0ZM-22.9 0Q-25.3 0 -26.7 -0.4Q-28.2 -0.8 -28.8 -2Q-29.4 -3.2 -29.4 -5.4V-14.1H-32.5V-18.8H-29.4V-23.6H-23.2V-18.8H-19.1V-14.1H-23.2V-7.1Q-23.2 -5.9 -22.6 -5.5Q-22.1 -5.1 -20.7 -5.1H-19.1V0ZM-15.8 0V-26.9H-9.5V-16.4Q-9.1 -17.1 -8.3 -17.8Q-7.5 -18.5 -6.3 -18.9Q-5.1 -19.4 -3.7 -19.4Q-1.4 -19.4 0 -18.6Q1.4 -17.7 2.1 -16.1Q2.7 -14.5 2.7 -12.1V0H-3.6V-10.8Q-3.6 -12.1 -3.8 -12.9Q-4.1 -13.8 -4.7 -14.2Q-5.3 -14.6 -6.3 -14.6Q-8 -14.6 -8.8 -13.3Q-9.5 -12 -9.5 -9.6V0ZM28.6 7.8Q27 7.8 25.4 7.4Q23.7 7 22.3 6.1Q20.9 5.2 20 3.5L24.9 1.3Q25.4 2.1 26.3 2.6Q27.2 3.1 28.7 3.1Q29.5 3.1 30.3 2.8Q31.1 2.5 31.7 1.7Q32.2 1 32.2 -0.3V-3.6Q30.9 -2.1 29.3 -1.4Q27.7 -0.8 26.2 -0.8Q24.2 -0.8 22.3 -1.9Q20.5 -3 19.3 -5Q18.1 -7 18.1 -9.9Q18.1 -13.2 19.3 -15.3Q20.5 -17.4 22.3 -18.4Q24.1 -19.5 26 -19.5Q27.7 -19.5 29.4 -18.7Q31.1 -17.9 32.2 -16.3L33 -18.8H38.4V-1.6Q38.4 1.8 37.2 3.9Q36 5.9 33.7 6.9Q31.5 7.8 28.6 7.8ZM28.5 -5.6Q29.6 -5.6 30.5 -6Q31.4 -6.4 31.9 -7.4Q32.5 -8.3 32.5 -10Q32.5 -11.8 31.9 -12.8Q31.4 -13.8 30.5 -14.2Q29.6 -14.6 28.5 -14.6Q27 -14.6 25.8 -13.6Q24.6 -12.6 24.6 -10.2Q24.6 -7.9 25.8 -6.7Q27 -5.6 28.5 -5.6ZM47.7 0.5Q45.7 0.5 44.2 -0.2Q42.7 -0.9 41.8 -2.2Q41 -3.4 41 -5.1Q41 -7.4 42.5 -8.8Q44.1 -10.2 46.9 -11Q49.7 -11.7 53.6 -11.9V-12.5Q53.6 -14 52.8 -14.6Q51.9 -15.2 50.5 -15.2Q49.4 -15.2 48.5 -14.6Q47.7 -14.1 47.4 -13.1L42 -15Q43 -16.8 45.2 -18.1Q47.5 -19.4 50.8 -19.4Q55 -19.4 57.3 -17.6Q59.6 -15.8 59.6 -11.9V-7Q59.6 -5.7 59.7 -4.4Q59.8 -3 59.9 -1.9Q60.1 -0.7 60.3 0H54.4L53.8 -2.2Q52.7 -0.7 51.1 -0.1Q49.6 0.5 47.7 0.5ZM49.9 -3.8Q51 -3.8 51.9 -4.1Q52.7 -4.4 53.1 -5.3Q53.6 -6.2 53.6 -7.8V-8.2Q50.2 -8.1 48.9 -7.4Q47.6 -6.6 47.6 -5.6Q47.6 -4.8 48.2 -4.3Q48.9 -3.8 49.9 -3.8ZM71.5 0Q69.1 0 67.7 -0.4Q66.2 -0.8 65.6 -2Q65 -3.2 65 -5.4V-14.1H61.8V-18.8H65V-23.6H71.2V-18.8H75.3V-14.1H71.2V-7.1Q71.2 -5.9 71.8 -5.5Q72.3 -5.1 73.7 -5.1H75.3V0ZM88.3 0.5Q85.2 0.5 82.8 -0.7Q80.4 -1.9 79.1 -4.1Q77.7 -6.4 77.7 -9.6Q77.7 -12.6 79.1 -14.8Q80.5 -17 82.9 -18.2Q85.2 -19.4 88 -19.4Q90.3 -19.4 92.2 -18.6Q94.1 -17.7 95.4 -16.2Q96.7 -14.7 97.4 -12.5Q98 -10.4 97.8 -7.8H83.8Q84 -6.9 84.4 -6.3Q84.8 -5.6 85.4 -5.2Q85.9 -4.8 86.6 -4.5Q87.3 -4.3 88.1 -4.3Q89.4 -4.3 90.3 -4.7Q91.3 -5.1 91.8 -5.7L96.7 -3.8Q95.1 -1.6 92.8 -0.6Q90.5 0.5 88.3 0.5ZM83.8 -11.4H92.1Q92 -12.6 91.4 -13.4Q90.9 -14.1 90.1 -14.5Q89.2 -14.8 88.2 -14.8Q87.2 -14.8 86.2 -14.5Q85.3 -14.1 84.7 -13.4Q84 -12.7 83.8 -11.4Z",
};
const ease = (x) => 1 - (1 - Math.min(1, Math.max(0, x))) ** 3;

/** Rings of light spreading from the horizon. */
const sky = (cx, cy, colors, step = 120, first = 90) =>
  `<rect width="1280" height="720" fill="${colors[0]}"/>` +
  colors.slice(1).map((c, i) => `<circle cx="${cx}" cy="${cy}" r="${first + step * (colors.length - 2 - i)}" fill="${c}"/>`).join("");

const person = (x, y, s, { coat, hat = C.night, arm = "" }) => `
  <g transform="translate(${x} ${y}) scale(${s})">
    <path d="M-17 0 L-13 -58 H13 L17 0 H4 L0 -40 L-4 0 Z" fill="${C.night}"/>
    <path d="M-25 -46 L-19 -118 Q0 -134 19 -118 L25 -46 Z" fill="${coat}"/>
    ${arm}
    <circle cy="-142" r="16" fill="${C.skin}"/>
    <path d="M-18 -145 Q-16 -165 0 -165 Q16 -165 18 -145 L27 -143 V-139 H-18 Z" fill="${hat}"/>
  </g>`;

const crate = (x, y, w, h, body, dark, mark = "") => `
  <g transform="translate(${x} ${y})">
    <rect width="${w}" height="${h}" fill="${body}"/>
    <path d="M0 0H${w}V12H0ZM0 ${h - 12}H${w}V${h}H0ZM0 0H12V${h}H0ZM${w - 12} 0H${w}V${h}H${w - 12}Z" fill="${dark}"/>${mark}
  </g>`;

function station(p) {
  const lamp = 0.85 + 0.15 * Math.sin(p * 14);
  return sky(930, 600, [C.night, "#220d50", C.dusk, "#3a1788", C.plum], 150, 120) + `
    <g fill="${C.white}"><circle cx="120" cy="90" r="3"/><circle cx="330" cy="150" r="2.5"/><circle cx="560" cy="70" r="3"/><circle cx="210" cy="230" r="2"/><circle cx="1180" cy="80" r="2.5"/></g>
    <path d="M620 560 L760 430 L860 500 L980 400 L1130 520 L1280 440 V600 H620 Z" fill="${C.dusk}"/>
    <rect y="560" width="1280" height="160" fill="#0f0624"/><rect y="560" width="1280" height="10" fill="${C.iris}"/>
    <path d="M0 210 H640 L700 262 H0 Z" fill="#0f0624"/><path d="M0 262 H700 V276 H0 Z" fill="${C.iris}"/>
    <g fill="#0f0624"><rect x="90" y="270" width="20" height="292"/><rect x="350" y="270" width="20" height="292"/><rect x="600" y="270" width="20" height="292"/>
      <path d="M110 276 L170 276 L110 336ZM350 276 L290 276 L350 336ZM370 276 L430 276 L370 336ZM600 276 L540 276 L600 336Z"/></g>
    <rect x="150" y="300" width="160" height="50" fill="${C.white}"/><path transform="translate(230 336)" d="${SIGN.station}" fill="${C.night}"/>
    <g transform="translate(485 330)"><rect x="-3" y="-56" width="6" height="24" fill="#0f0624"/><circle r="36" fill="#0f0624"/><circle r="29" fill="${C.mist}"/><path d="M0 0 V21 M0 0 L-13 -8" stroke="${C.night}" stroke-width="5" stroke-linecap="round"/></g>
    <circle cx="792" cy="482" r="${70 * lamp}" fill="${C.yellow}" opacity=".22"/>
    ${person(700, 575, 1.25, { coat: C.box, arm: `<path d="M20 -112 L52 -78" stroke="${C.box}" stroke-width="13" stroke-linecap="round"/><rect x="58" y="-88" width="24" height="30" rx="4" fill="${C.yellow}"/><path d="M60 -88 Q70 -104 80 -88" fill="none" stroke="${C.yellow}" stroke-width="4"/>` })}
    ${person(870 - 40 * ease(p * 1.5), 578, 1.3, { coat: C.green })}
    ${person(1010 - 56 * ease(p * 1.3), 582, 1.2, { coat: C.iris })}
    ${person(1160 - 80 * ease(p * 1.2), 580, 1.28, { coat: C.mist })}`;
}

function boxes(p) {
  const lit = Math.min(8, Math.floor(p * 11));
  const spots = [[120, 430], [290, 430], [460, 430], [630, 430], [205, 290], [375, 290], [545, 290], [375, 150]];
  return sky(300, 560, [C.plum, C.violet, C.iris, C.lilac, C.mist], 170, 150) + `
    <rect y="560" width="1280" height="160" fill="${C.night}"/><path d="M0 592 H1280 V608 H0 Z" fill="${C.iris}"/>
    ${spots.map(([x, y], i) => crate(x, y, 160, 132, C.box, C.boxDark,
      `<path d="M58 44 H102 V88 H58 Z" fill="${i < lit ? C.white : C.boxDark}"/>${i < lit ? `<path d="M68 66 L78 76 L93 56" fill="none" stroke="${C.greenDark}" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>` : ""}`)).join("")}
    ${person(985, 628, 2.35, { coat: C.green, arm: `<g transform="rotate(${-5 + 5 * Math.sin(p * 16)} -20 -105)"><path d="M-18 -110 L-52 -78" stroke="${C.greenDark}" stroke-width="13" stroke-linecap="round"/></g><g transform="translate(-86 -110) rotate(-8)"><rect width="38" height="50" rx="3" fill="${C.white}"/><rect x="12" y="-5" width="14" height="9" fill="${C.night}"/><path d="M8 15H30M8 25H30M8 35H22" stroke="${C.plum}" stroke-width="3"/></g>` })}`;
}

const wheel = (x, turn) => `<g transform="translate(${x} 0)"><circle r="48" fill="#0f0624"/><circle r="22" fill="${C.steel}"/><g transform="rotate(${turn})"><path d="M0 -17V17M-17 0H17" stroke="${C.dusk}" stroke-width="6"/></g></g>`;
/** The truck, with its wheels resting on y = 0. */
export const truck = (turn = 0) => `
  <g transform="translate(0 -48)">
    <rect x="-300" y="-238" width="400" height="222" fill="${C.green}"/><rect x="-300" y="-238" width="400" height="22" fill="${C.greenLight}"/>
    <path d="M-262 -190V-44M-212 -190V-44M-162 -190V-44M-112 -190V-44M-62 -190V-44M-12 -190V-44M38 -190V-44M76 -190V-44" stroke="${C.greenDark}" stroke-width="7"/>
    <path d="M112 -16 V-184 Q112 -196 124 -196 H214 Q226 -196 232 -184 L266 -104 L300 -92 Q310 -88 310 -76 V-16 Z" fill="${C.green}"/>
    <path d="M150 -170 H208 L236 -104 H150 Z" fill="${C.mist}"/><path d="M150 -170 H176 L150 -128 Z" fill="${C.white}"/>
    <rect x="152" y="-84" width="30" height="8" fill="${C.greenDark}"/><circle cx="298" cy="-58" r="12" fill="${C.yellow}"/>
    <path d="M-312 -20 H322 V0 H-312 Z" fill="${C.greenDark}"/>
    ${wheel(-206, turn)}${wheel(-98, turn)}${wheel(222, turn)}
  </g>`;

/** Everything in the gate scene except the truck. `left` adds empty sky on that side; `gate` can be left out. */
export const gateBack = (left = 0, gate = true) => `<g transform="translate(${left} 0)">${sky(905, 545, [C.iris, "#b896fb", C.lilac, "#dac8ff", C.mist, C.glow], 128, 92).replace('<rect width="1280"', `<rect x="${-left}" width="${1280 + left}"`)}
    <path d="M${-left} 540 L-420 455 L-150 520 L0 500 L150 430 L290 490 L450 390 L640 520 L820 470 L1010 530 L1280 450 V600 H${-left} Z" fill="${C.violet}"/>
    <rect x="${-left}" y="556" width="${1280 + left}" height="164" fill="${C.night}"/><path d="M${-left} 556 H1280 V566 H${-left} Z" fill="${C.plum}"/>
    <path d="M-660 650H-520M-420 650H-280M-180 650H-40M60 650H200M300 650H440M540 650H680M780 650H920M1020 650H1160" stroke="${C.violet}" stroke-width="8"/>
    ${gate ? `<g fill="#0f0624"><rect x="960" y="196" width="34" height="364"/><rect x="1196" y="196" width="34" height="364"/><rect x="930" y="164" width="330" height="74"/></g>
    <rect x="942" y="176" width="306" height="50" fill="${C.white}"/><path transform="translate(1095 215)" d="${SIGN.gate}" fill="${C.night}"/>` : ""}</g>`;

function gate(p) {
  const x = -340 + 850 * ease(p * 1.7);
  return gateBack() + `
    <g transform="rotate(${62 * ease((p - 0.25) * 2)} 1212 470)"><rect x="986" y="462" width="230" height="16" fill="${C.white}"/><path d="M1010 462h36v16h-36zM1082 462h36v16h-36zM1154 462h36v16h-36z" fill="${C.night}"/></g>
    <g transform="translate(${x} 616)">${truck(x * 1.2)}</g>`;
}

function paint(p) {
  const can = `<g transform="translate(45 40)"><rect width="70" height="62" rx="4" fill="${C.steel}"/><path d="M0 0H70V22Q62 22 62 34Q62 42 55 42Q48 42 48 30Q48 24 40 24Q32 24 32 40Q32 50 24 50Q16 50 16 34Q16 22 0 22Z" fill="${C.yellow}"/><ellipse cx="35" cy="0" rx="35" ry="8" fill="${C.yellow}"/></g>`;
  const at = [[330, 400], [560, 400], [790, 400], [330, 220], [560, 220], [790, 220]];
  return `<rect width="1280" height="720" fill="${C.lilac}"/><circle cx="640" cy="360" r="560" fill="${C.mist}"/>
    <rect y="620" width="1280" height="100" fill="${C.night}"/>
    <rect x="232" y="96" width="816" height="512" fill="${C.greenDark}"/><rect x="258" y="122" width="764" height="460" fill="${C.night}"/>
    <path d="M232 96 L${232 - 150 * ease(p * 2.2)} 66 V642 L232 608 Z" fill="${C.green}"/><path d="M1048 96 L${1048 + 150 * ease(p * 2.2)} 66 V642 L1048 608 Z" fill="${C.green}"/>
    ${at.map(([x, y], i) => `<g transform="translate(0 ${-10 * Math.max(0, Math.sin((p * 7 - i * 0.55)) * (p * 7 > i * 0.55 && p * 7 < i * 0.55 + Math.PI ? 1 : 0))})">${crate(x, y, 160, 150, C.box, C.boxDark, can)}</g>`).join("")}
    <rect x="258" y="550" width="764" height="32" fill="${C.greenDark}"/>
    <rect x="250" y="612" width="780" height="26" fill="${C.steel}"/><rect x="262" y="616" width="90" height="16" fill="${C.violet}"/><rect x="928" y="616" width="90" height="16" fill="${C.violet}"/>`;
}

/** When each scene starts, in seconds. Cuts fall in the pauses between lines. */
export const CUTS = [[0, station], [3.2, boxes], [7.0, gate], [10.4, paint]];
export const DURATION = 15.916667;
export function frame(t) {
  const i = CUTS.findLastIndex(([at]) => t >= at);
  const end = CUTS[i + 1]?.[0] ?? DURATION;
  return CUTS[i][1]((t - CUTS[i][0]) / (end - CUTS[i][0]));
}
