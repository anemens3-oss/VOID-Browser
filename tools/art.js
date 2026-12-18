const fs = require("fs");
fs.mkdirSync("src/walls", { recursive: true });
const names = [
  "Туман",
  "Рассвет",
  "Хвойный берег",
  "Синий час",
  "Прибой",
  "Шёлк",
  "Орбиты",
  "Течение",
  "Атриум",
  "Аркада",
  "Фасад",
  "Равновесие",
  "Песок",
  "Полночь",
  "Графит",
  "Спутник",
  "Затмение",
  "Пульсар",
  "Соты",
  "Сталь",
  "Сирень",
  "Мох",
  "Персик",
  "Лёд",
];
let cats =
  "Nature Nature Nature Nature Abstract Abstract Abstract Abstract Architecture Architecture Architecture Minimal Minimal Dark Dark Space Space Space Industrial Industrial Gradients Gradients Gradients Gradients".split(
    " ",
  );
const palettes = [
  "172f49 9ebccc fff2cc",
  "612d50 f7a783 ffe3bd",
  "102d33 86bbab eceecb",
  "151d44 6775ba ffcbbe",
  "062844 159aac b6f3dd",
  "432451 cc737f fde0b0",
  "222652 646aba e9cbff",
  "531345 cc5169 f7c798",
  "344657 d1a77f fff5de",
  "26394a 98b6cc f3e3da",
  "47302b ad6247 f5d6aa",
  "36544f 90ac96 f4efd6",
  "80482c d7a277 f7e2bb",
  "030716 213867 90ceff",
  "0b1014 384550 81929a",
  "060b28 34548a f1cca2",
  "140d28 6f3567 ff9874",
  "081b21 17737b 81ebce",
  "121f2b 536477 e89055",
  "151c22 61717d e4edf0",
  "574587 c598e2 fce4d8",
  "123e4b 61b194 f2e7ac",
  "a13956 ea8468 ffe1ab",
  "214768 76c8d8 d7d5ff",
];
let catalog = names.map((name, i) => {
  let [a, b, c] = palettes[i].split(" ").map((x) => "#" + x),
    seed = i + 79,
    r = () => (seed = (seed * 16807) % 2147483647) / 2147483647,
    many = (n, f) => Array.from({ length: n }, (_, j) => f(j)).join("");
  let scene = "",
    circle = (x, y, d, color) =>
      '<circle cx="' +
      x +
      '" cy="' +
      y +
      '" r="' +
      d +
      '" fill="' +
      color +
      '"/>';
  if (i < 4)
    scene =
      circle(340 + i * 355, 295 + i * 42, 72, c) +
      many(8, (j) => {
        let noise = 0;
        return (
          '<path fill="' +
          a +
          '" opacity="' +
          (0.12 + j * 0.101) +
          '" d="M0 1200 ' +
          many(501, (k) => {
            noise = noise * 0.91 + (r() - 0.5) * 16;
            let x = k * 4;
            return (
              "L" +
              x +
              " " +
              Math.round(
                438 +
                  j * 93 +
                  Math.sin(k / 58 + i + j * 3) * 112 +
                  Math.cos(k / 17 + j) * 29 +
                  noise,
              )
            );
          }) +
          'V1200Z"/>'
        );
      });
  else if (i < 8 || i === 14)
    scene = many(
      135,
      (j) =>
        '<path d="M-50 ' +
        j * 9 +
        " Q550 " +
        (1250 - j * 12) +
        " 980 " +
        (550 + Math.cos(j / 56 + i) * 460) +
        " T2100 " +
        j * 10 +
        '" stroke="' +
        (j % 8 ? c : a) +
        '" stroke-width="' +
        (2 + 2 * Math.cos(j / 17)) +
        '" opacity=".52" fill="none"/>',
    );
  else if (i < 11 || i === 18 || i === 19)
    scene = many(
      22,
      (j) =>
        '<rect transform="rotate(' +
        (((i * 19) % 65) - 30) +
        ' 1000 600)" x="' +
        (j * 115 - 350) +
        '" y="' +
        (240 + 220 * Math.sin(j / 6 + i)) +
        '" width="116" height="1550" rx="' +
        (i === 9 ? 58 : 1) +
        '" fill="url(#metal)"/>',
    );
  else if (i < 13)
    scene =
      circle(1380, 410, 275, c) +
      circle(660, 1220, 815, a) +
      circle(1520, 1480, 847, b);
  else if (i < 18)
    scene =
      many(1050, () =>
        circle(
          Math.floor(r() * 2000),
          Math.floor(r() * 1200),
          (r() * 1.5).toFixed(1),
          c,
        ),
      ) +
      circle(330 + (i % 3) * 640, 650, 430, "url(#orb)") +
      circle(1330, 180, 28, "url(#orb)");
  let grad = (type, id, colors, params) =>
    "<" +
    type +
    'Gradient id="' +
    id +
    '" ' +
    params +
    ">" +
    colors
      .map(
        (color, n) =>
          '<stop offset="' +
          n / (colors.length - 1) +
          '" stop-color="' +
          color +
          '"/>',
      )
      .join("") +
    "</" +
    type +
    "Gradient>";
  fs.writeFileSync(
    "src/walls/" + i + ".svg",
    '<svg xmlns="http://www.w3.org/2000/svg" width="2000" height="1200" viewBox="0 0 2000 1200"><defs>' +
      grad(
        "linear",
        "sky",
        i < 4 ? [b, c, b] : i >= 20 ? [a, b, c] : [a, b, a],
        'x2="' + (i < 4 ? 0 : 1) + '" y2="1"',
      ) +
      grad("linear", "metal", [c, b, a], 'x2="1"') +
      grad("radial", "orb", [a, a, b, c], 'cx=".62" cy=".62" r=".65"') +
      '</defs><path fill="url(#sky)" d="M0 0H2000V1200H0Z"/>' +
      scene +
      "</svg>",
  );
  return { name, cat: cats[i], id: i };
});
fs.writeFileSync("src/catalog.js", "const catalog=" + JSON.stringify(catalog));
