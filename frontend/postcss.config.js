import tailwindcss from 'tailwindcss';
import autoprefixer from 'autoprefixer';
import themePalette from './theme-palette.js';

export default { plugins: [tailwindcss(), themePalette, autoprefixer()] };
