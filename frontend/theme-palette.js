// Theme existing utility classes and component styles by the role of their color.
// Keep the literal declaration as a fallback for browsers without light-dark().
const colorToken = /#(?:[0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{4}|[0-9a-f]{3})\b|\brgb\(\s*\d+\s+\d+\s+\d+(?:\s*\/\s*(?:var\(--[\w-]+(?:\s*,\s*[\d.]+%?)?\)|[\d.]+%?))?\s*\)/gi;

function channels(token) {
  if (token[0] !== '#') {
    const [, red, green, blue, alpha] = token.match(/rgb\(\s*(\d+)\s+(\d+)\s+(\d+)(?:\s*\/\s*(.*?))?\s*\)$/i);
    return { rgb: [Number(red), Number(green), Number(blue)], alpha };
  }
  let hex = token.slice(1);
  if (hex.length <= 4) hex = [...hex].map(digit => digit + digit).join('');
  return {
    rgb: [0, 2, 4].map(offset => parseInt(hex.slice(offset, offset + 2), 16)),
    alpha: hex.length === 8 ? String(parseInt(hex.slice(6), 16) / 255) : undefined,
  };
}

function colorRole(property) {
  if (property === 'color' || property === '-webkit-text-fill-color') return 'text';
  if (/^(background(?:-color|-image)?|--tw-gradient-(?:from|to|via))$/.test(property)) return 'surface';
  if (/^(border(?:-[a-z]+)*|outline(?:-color)?|--tw-ring-color)$/.test(property)) return 'border';
  return null;
}

function darkColor(token, role) {
  const { rgb, alpha } = channels(token);
  const [red, green, blue] = rgb;
  const brightness = (red + green + blue) / 3;
  const tinted = Math.max(...rgb) - Math.min(...rgb) > 10;
  let dark;
  if (role === 'text' && brightness < 157) {
    dark = tinted ? rgb.map(value => Math.round(175 + value * .31)) : [226, 233, 228];
  } else if (role === 'surface' && brightness > 178) {
    const shade = Math.round(26 + (255 - brightness) * .33);
    dark = tinted
      ? rgb.map(value => Math.round(shade + (value - brightness) * .33))
      : [shade - 4, shade + 6, shade + 3];
  } else if (role === 'border' && brightness > 155) {
    dark = tinted ? rgb.map(value => Math.round(50 + (value - brightness) * .38)) : [52, 69, 61];
  }
  return dark ? 'rgb(' + dark.join(' ') + (alpha ? ' / ' + alpha : '') + ')' : token;
}

export default {
  postcssPlugin: 'edumind-theme-palette',
  OnceExit(root) {
    root.walkDecls(declaration => {
      const role = colorRole(declaration.prop);
      const selector = declaration.parent.selector || '';
      if (!role || selector.includes('.landing-') || selector.includes('.theme-toggle') ||
          declaration.value.includes('light-dark(') || declaration.value.includes('url(')) return;
      const value = declaration.value.replace(colorToken, token => {
        const alternative = darkColor(token, role);
        return alternative === token ? token : 'light-dark(' + token + ', ' + alternative + ')';
      });
      if (value !== declaration.value) declaration.cloneAfter({ value });
    });
  }
};
