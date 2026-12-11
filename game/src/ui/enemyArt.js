// The figures on the table: each enemy and the keeper's boat as a paper cut-out, printed in two blocks.
// The body is laid down once in a spot colour 5px off-register, then in paper with a 3px ink outline;
// the ink details (eyes, plates, ribs) go on top. Drawn on a 200x160 grid, bold enough to read small.

const FIGURES = {
  wreckCrab: {
    body: [
      'M48 100C48 78 72 66 100 66C128 66 152 78 152 100C152 118 130 130 100 130C70 130 48 118 48 100Z',
      'M56 92L34 70L40 64L62 86Z', 'M22 62C18 44 32 30 48 34L44 46C36 44 32 50 36 58L46 54L50 62C42 70 28 72 22 62Z',
      'M144 92L166 70L160 64L138 86Z', 'M178 62C182 44 168 30 152 34L156 46C164 44 168 50 164 58L154 54L150 62C158 70 172 72 178 62Z',
      'M56 112L30 124L28 119L54 106Z', 'M60 120L36 138L33 134L57 115Z', 'M70 126L52 148L48 145L66 122Z',
      'M144 112L170 124L172 119L146 106Z', 'M140 120L164 138L167 134L143 115Z', 'M130 126L148 148L152 145L134 122Z',
      'M86 68L84 54L89 54L91 68Z', 'M114 68L116 54L111 54L109 68Z',
      'M80 50a6 6 0 1 0 12 0a6 6 0 1 0-12 0Z', 'M108 50a6 6 0 1 0 12 0a6 6 0 1 0-12 0Z',
    ],
    detail: [
      'M64 86H136V92H64Z', 'M58 101H142V107H58Z', 'M66 115H134V120H66Z',
      'M82 76H88V82H82Z', 'M112 76H118V82H112Z', 'M96 93H104V100H96Z',
      'M84 50a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0-5 0Z', 'M111 50a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0-5 0Z',
    ],
  },
  gullWraith: {
    body: [
      'M84 76C64 56 40 44 10 38C22 48 28 58 30 66C38 63 45 67 47 74C55 71 61 77 61 84C69 81 78 84 84 92Z',
      'M116 76C136 56 160 44 190 38C178 48 172 58 170 66C162 63 155 67 153 74C145 71 139 77 139 84C131 81 122 84 116 92Z',
      'M100 58C113 58 121 70 121 85C121 101 111 113 100 122C89 113 79 101 79 85C79 70 87 58 100 58Z',
      'M90 46a12 12 0 1 0 24 0a12 12 0 1 0-24 0Z', 'M112 42L134 48L112 53Z',
      'M90 116L80 146L94 132L100 152L106 132L120 146L110 116Z',
    ],
    detail: [
      'M38 50L70 72L67 75L35 53Z', 'M162 50L130 72L133 75L165 53Z', 'M48 60L72 80L69 82L45 62Z', 'M152 60L128 80L131 82L155 62Z',
      'M101 43a3.5 3.5 0 1 0 7 0a3.5 3.5 0 1 0-7 0Z', 'M92 84H108V88H92Z', 'M94 96H106V100H94Z',
    ],
  },
  kelpStrangler: {
    body: [
      'M70 152C60 122 66 90 80 70C88 58 92 40 100 22C108 40 112 58 120 70C134 90 140 122 130 152Z',
      'M74 110C50 104 36 86 30 64C28 56 34 52 38 58C44 76 56 92 78 98Z',
      'M126 104C150 98 164 80 170 58C172 50 166 48 162 54C156 72 144 86 122 92Z',
      'M70 136C48 140 30 134 20 120L26 115C36 125 50 129 68 125Z', 'M130 136C152 140 170 134 180 120L174 115C164 125 150 129 132 125Z',
      'M100 24C94 14 96 6 104 2C106 10 106 18 100 24Z', 'M88 40C80 34 78 26 82 18C88 24 90 32 88 40Z', 'M112 40C120 34 122 26 118 18C112 24 110 32 112 40Z',
    ],
    detail: [
      'M84 86C88 81 95 81 98 86C95 91 88 91 84 86Z', 'M102 86C105 81 112 81 116 86C112 91 105 91 102 86Z',
      'M98.5 98H101.5V146H98.5Z', 'M86 110L98 120L96 122L84 112Z', 'M114 110L102 120L104 122L116 112Z', 'M84 128L98 136L97 138L83 130Z', 'M116 128L102 136L103 138L117 130Z',
    ],
  },
  brineLeech: {
    body: [
      'M24 122a15 13 0 1 0 30 0a15 13 0 1 0-30 0Z', 'M46 128a17 15 0 1 0 34 0a17 15 0 1 0-34 0Z',
      'M72 126a19 17 0 1 0 38 0a19 17 0 1 0-38 0Z', 'M100 114a19 17 0 1 0 38 0a19 17 0 1 0-38 0Z',
      'M124 96a17 16 0 1 0 34 0a17 16 0 1 0-34 0Z', 'M140 74a15 14 0 1 0 30 0a15 14 0 1 0-30 0Z',
      'M138 46a22 22 0 1 0 44 0a22 22 0 1 0-44 0Z',
    ],
    detail: [
      'M146 46a14 14 0 1 0 28 0a14 14 0 1 0-28 0Z',
      'M38 114H42V130H38Z', 'M62 119H66V137H62Z', 'M90 116H94V136H90Z', 'M118 104H122V124H118Z', 'M140 87H144V105H140Z', 'M154 66H158V82H154Z',
    ],
    paperDetail: ['M151 46L156 40L158 46Z', 'M160 36L165 34L163 40Z', 'M168 44L163 49L162 43Z', 'M159 56L156 51L161 51Z'],
  },
  hullCrab: {
    scale: 0.72,
    from: 'wreckCrab',
  },
  bellDiver: {
    body: [
      'M50 130C50 70 70 30 100 30C130 30 150 70 150 130Z', 'M38 128H162V142H38Z', 'M94 4H106V32H94Z',
      'M60 142C50 151 36 151 26 141L30 136C38 142 48 142 54 136Z', 'M140 142C150 151 164 151 174 141L170 136C162 142 152 142 146 136Z',
      'M86 142C84 153 76 159 66 157L68 151C74 152 78 148 80 142Z', 'M114 142C116 153 124 159 134 157L132 151C126 152 122 148 120 142Z',
    ],
    detail: [
      'M76 84a24 24 0 1 0 48 0a24 24 0 1 0-48 0Z', 'M97 10H103V27H97Z',
      'M60 110H66V116H60Z', 'M134 110H140V116H134Z', 'M66 80H72V86H66Z', 'M128 80H134V86H128Z', 'M80 50H86V56H80Z', 'M114 50H120V56H114Z',
      'M46 132H154V136H46Z',
    ],
    paperDetail: ['M97 64H103V104H97Z', 'M80 81H120V87H80Z', 'M88 72a4 4 0 1 0 8 0a4 4 0 1 0-8 0Z'],
  },
  keeper: {
    body: [
      'M10 112H190C182 132 160 146 132 146H70C40 146 18 132 10 112Z',
      'M78 112C76 92 82 70 98 64C114 70 120 92 118 112Z', 'M88 60a12 13 0 1 0 24 0a12 13 0 1 0-24 0Z',
      'M86 54C88 40 98 34 100 32C104 36 112 42 112 54Z',
      'M150 112V34H156V112Z', 'M140 34H166V38H140Z', 'M142 40H164V64H142Z', 'M140 64H166V70H140Z',
      'M40 96L120 84L121 89L41 101Z', 'M20 102L46 98L48 108L22 112Z',
    ],
    detail: [
      'M24 120H176V124H24Z', 'M40 132H160V135H40Z', 'M92 62H108V66H92Z',
      'M95 80H101V110H95Z',
    ],
    lamp: 'M146 44H160V60H146Z',
  },
};

/** The SVG markup of a figure by enemy id (or 'keeper'). `spot` names the spot colour role. */
export function figureMarkup(id, spot = 'murk') {
  let figure = FIGURES[id];
  let transform = '';
  if (figure?.from) {
    transform = ` transform="translate(${(200 - 200 * figure.scale) / 2} ${160 - 160 * figure.scale}) scale(${figure.scale})"`;
    figure = FIGURES[figure.from];
  }
  if (!figure) figure = FIGURES.wreckCrab;
  const body = figure.body.map((d) => `<path d="${d}"/>`).join('');
  const detail = figure.detail.map((d) => `<path fill-rule="evenodd" d="${d}"/>`).join('');
  const paperDetail = (figure.paperDetail ?? []).map((d) => `<path d="${d}"/>`).join('');
  const lamp = figure.lamp ? `<path class="fig-lamp" d="${figure.lamp}"/>` : '';
  return `<svg class="figure spot-${spot}" viewBox="0 0 200 160" aria-hidden="true"><g${transform}>`
    + `<g class="fig-spot" transform="translate(5 5)">${body}</g>`
    + `<g class="fig-outline">${body}</g>`
    + `<g class="fig-paper">${body}</g>`
    + `<g class="fig-ink">${detail}</g><g class="fig-cut">${paperDetail}</g>${lamp}</g></svg>`;
}

/** Enemy ids that have their own figure. */
export const FIGURE_IDS = Object.keys(FIGURES);
